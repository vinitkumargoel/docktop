"""
Stack (Docker Compose) management routes
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import yaml
import subprocess
import os
import tempfile
from collections import defaultdict
from typing import Dict, List, Tuple

from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.user import User
from app.models.stack import Stack
from app.schemas.stack import (
    StackCreate, StackUpdate, StackResponse, StackListResponse,
    ComposeValidation
)
from app.services.docker_service import docker_service

router = APIRouter(prefix="/api/stacks", tags=["Stacks"])


def validate_compose(content: str) -> ComposeValidation:
    """Validate docker-compose content"""
    errors = []
    warnings = []
    services = []
    
    try:
        data = yaml.safe_load(content)
        
        if not isinstance(data, dict):
            errors.append("Invalid YAML: must be a dictionary")
            return ComposeValidation(valid=False, errors=errors)
        
        if 'services' not in data:
            errors.append("Missing 'services' key")
        else:
            services = list(data['services'].keys())
            
            for service_name, service in data['services'].items():
                if 'image' not in service and 'build' not in service:
                    errors.append(f"Service '{service_name}' must have 'image' or 'build'")
        
        # Check version (deprecated in newer compose)
        if 'version' in data:
            warnings.append("'version' is deprecated in Docker Compose v2+")
        
    except yaml.YAMLError as e:
        errors.append(f"YAML parse error: {str(e)}")
    
    return ComposeValidation(
        valid=len(errors) == 0,
        errors=errors,
        warnings=warnings,
        services=services
    )


def build_stack_container_map(containers: List[Dict]) -> Dict[str, List[Dict]]:
    """
    Build a mapping of stack names to their containers.
    This allows O(1) lookup instead of O(n) per stack.
    """
    stack_containers = defaultdict(list)
    for container in containers:
        project = container.get('labels', {}).get('com.docker.compose.project')
        if project:
            stack_containers[project].append(container)
    return stack_containers


def get_stack_status_from_containers(stack_name: str, stack_containers: Dict[str, List[Dict]]) -> Tuple[str, List[str]]:
    """
    Get stack status using pre-built container map.
    This is the optimized version that avoids N+1 queries.
    """
    containers = stack_containers.get(stack_name, [])
    
    if not containers:
        return "stopped", []
    
    running = sum(1 for c in containers if c.get('state') == 'running')
    total = len(containers)
    
    container_names = [c['name'] for c in containers]
    
    if running == total:
        return "running", container_names
    elif running == 0:
        return "stopped", container_names
    else:
        return "partial", container_names


def get_stack_status(stack_name: str) -> Tuple[str, List[str]]:
    """
    Get stack status by checking containers.
    Note: For listing multiple stacks, use build_stack_container_map + get_stack_status_from_containers instead.
    """
    containers = docker_service.list_containers(all=True)
    stack_containers = build_stack_container_map(containers)
    return get_stack_status_from_containers(stack_name, stack_containers)


@router.get("", response_model=StackListResponse)
async def list_stacks(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """List all stacks - optimized to avoid N+1 container queries"""
    result = await db.execute(select(Stack).order_by(Stack.created_at.desc()))
    stacks = result.scalars().all()
    
    # Fetch all containers ONCE and build a lookup map (fixes N+1)
    all_containers = docker_service.list_containers(all=True)
    stack_container_map = build_stack_container_map(all_containers)
    
    stack_responses = []
    for stack in stacks:
        # Use the pre-built map instead of fetching containers per stack
        status, containers = get_stack_status_from_containers(stack.name, stack_container_map)
        stack_responses.append(StackResponse(
            id=stack.id,
            name=stack.name,
            description=stack.description,
            status=status,
            is_from_marketplace=stack.is_from_marketplace,
            marketplace_app_id=stack.marketplace_app_id,
            containers=containers,
            created_at=stack.created_at,
            updated_at=stack.updated_at
        ))
    
    return StackListResponse(stacks=stack_responses, total=len(stack_responses))


@router.post("", response_model=StackResponse, status_code=status.HTTP_201_CREATED)
async def create_stack(
    data: StackCreate,
    deploy: bool = Query(True, description="Deploy stack after creation"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Create a new stack from docker-compose content"""
    # Validate compose content
    validation = validate_compose(data.compose_content)
    if not validation.valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"errors": validation.errors}
        )
    
    # Check if stack exists
    existing = await db.execute(select(Stack).where(Stack.name == data.name))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Stack '{data.name}' already exists"
        )
    
    # Create stack record
    stack = Stack(
        name=data.name,
        compose_content=data.compose_content,
        description=data.description,
        status="stopped"
    )
    db.add(stack)
    await db.commit()
    await db.refresh(stack)
    
    # Deploy if requested
    if deploy:
        try:
            await deploy_stack_compose(data.name, data.compose_content)
            stack.status = "running"
            await db.commit()
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to deploy stack: {str(e)}"
            )
    
    status_str, containers = get_stack_status(data.name)
    
    return StackResponse(
        id=stack.id,
        name=stack.name,
        description=stack.description,
        status=status_str,
        is_from_marketplace=stack.is_from_marketplace,
        marketplace_app_id=stack.marketplace_app_id,
        containers=containers,
        created_at=stack.created_at,
        updated_at=stack.updated_at
    )


@router.get("/{stack_id}", response_model=StackResponse)
async def get_stack(
    stack_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get stack details"""
    result = await db.execute(select(Stack).where(Stack.id == stack_id))
    stack = result.scalar_one_or_none()
    
    if not stack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stack not found")
    
    status_str, containers = get_stack_status(stack.name)
    
    return StackResponse(
        id=stack.id,
        name=stack.name,
        description=stack.description,
        status=status_str,
        is_from_marketplace=stack.is_from_marketplace,
        marketplace_app_id=stack.marketplace_app_id,
        containers=containers,
        created_at=stack.created_at,
        updated_at=stack.updated_at
    )


@router.get("/{stack_id}/compose")
async def get_stack_compose(
    stack_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get stack compose content"""
    result = await db.execute(select(Stack).where(Stack.id == stack_id))
    stack = result.scalar_one_or_none()
    
    if not stack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stack not found")
    
    return {"compose_content": stack.compose_content}


@router.put("/{stack_id}", response_model=StackResponse)
async def update_stack(
    stack_id: int,
    data: StackUpdate,
    redeploy: bool = Query(False, description="Redeploy stack after update"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Update a stack"""
    result = await db.execute(select(Stack).where(Stack.id == stack_id))
    stack = result.scalar_one_or_none()
    
    if not stack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stack not found")
    
    if data.compose_content:
        validation = validate_compose(data.compose_content)
        if not validation.valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"errors": validation.errors}
            )
        stack.compose_content = data.compose_content
    
    if data.description is not None:
        stack.description = data.description
    
    await db.commit()
    await db.refresh(stack)
    
    if redeploy and data.compose_content:
        try:
            await stop_stack_compose(stack.name)
            await deploy_stack_compose(stack.name, stack.compose_content)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to redeploy stack: {str(e)}"
            )
    
    status_str, containers = get_stack_status(stack.name)
    
    return StackResponse(
        id=stack.id,
        name=stack.name,
        description=stack.description,
        status=status_str,
        is_from_marketplace=stack.is_from_marketplace,
        marketplace_app_id=stack.marketplace_app_id,
        containers=containers,
        created_at=stack.created_at,
        updated_at=stack.updated_at
    )


@router.delete("/{stack_id}")
async def delete_stack(
    stack_id: int,
    remove_volumes: bool = Query(False, description="Remove associated volumes"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Delete a stack"""
    result = await db.execute(select(Stack).where(Stack.id == stack_id))
    stack = result.scalar_one_or_none()
    
    if not stack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stack not found")
    
    try:
        await stop_stack_compose(stack.name, remove_volumes=remove_volumes)
    except Exception:
        pass  # Stack might not be running
    
    await db.delete(stack)
    await db.commit()
    
    return {"message": f"Stack '{stack.name}' deleted"}


@router.post("/{stack_id}/start")
async def start_stack(
    stack_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Start a stack"""
    result = await db.execute(select(Stack).where(Stack.id == stack_id))
    stack = result.scalar_one_or_none()
    
    if not stack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stack not found")
    
    try:
        await deploy_stack_compose(stack.name, stack.compose_content)
        return {"message": f"Stack '{stack.name}' started"}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.post("/{stack_id}/stop")
async def stop_stack(
    stack_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Stop a stack"""
    result = await db.execute(select(Stack).where(Stack.id == stack_id))
    stack = result.scalar_one_or_none()
    
    if not stack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stack not found")
    
    try:
        await stop_stack_compose(stack.name)
        return {"message": f"Stack '{stack.name}' stopped"}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.post("/validate")
async def validate_compose_content(
    data: StackCreate,
    current_user: User = Depends(get_current_user)
):
    """Validate docker-compose content"""
    return validate_compose(data.compose_content)


# Helper functions for docker-compose operations
async def deploy_stack_compose(name: str, content: str):
    """Deploy a stack using docker compose"""
    with tempfile.TemporaryDirectory() as tmpdir:
        compose_file = os.path.join(tmpdir, "docker-compose.yml")
        with open(compose_file, "w") as f:
            f.write(content)
        
        result = subprocess.run(
            ["docker", "compose", "-p", name, "-f", compose_file, "up", "-d"],
            capture_output=True,
            text=True,
            cwd=tmpdir
        )
        
        if result.returncode != 0:
            raise Exception(result.stderr or result.stdout)


async def stop_stack_compose(name: str, remove_volumes: bool = False):
    """Stop a stack using docker compose"""
    cmd = ["docker", "compose", "-p", name, "down"]
    if remove_volumes:
        cmd.append("-v")
    
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode != 0:
        raise Exception(result.stderr or result.stdout)
