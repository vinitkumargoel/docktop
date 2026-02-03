"""
Container management routes
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from fastapi.responses import StreamingResponse
from typing import Optional, List
import json
import logging

from app.middleware.auth import get_current_user, get_admin_user
from app.models.user import User, UserRole
from app.services.docker_service import docker_service
from app.schemas.container import (
    ContainerCreate, ContainerRename, ContainerResponse, 
    ContainerListResponse, ContainerStats
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/containers", tags=["Containers"])


@router.get("", response_model=ContainerListResponse)
async def list_containers(
    all: bool = Query(True, description="Show all containers (including stopped)"),
    status: Optional[str] = Query(None, description="Filter by status"),
    name: Optional[str] = Query(None, description="Filter by name"),
    page: int = Query(1, ge=1, description="Page number"),
    per_page: int = Query(50, ge=1, le=200, description="Items per page"),
    current_user: User = Depends(get_current_user)
):
    """List all containers with pagination"""
    filters = {}
    if status:
        filters["status"] = status
    if name:
        filters["name"] = name
    
    containers = docker_service.list_containers(all=all, filters=filters if filters else None)
    total = len(containers)
    
    # Apply pagination
    start = (page - 1) * per_page
    end = start + per_page
    paginated = containers[start:end]
    
    return ContainerListResponse(
        containers=paginated, 
        total=total,
        page=page,
        per_page=per_page,
        pages=(total + per_page - 1) // per_page if total > 0 else 1
    )


@router.post("", response_model=ContainerResponse, status_code=status.HTTP_201_CREATED)
async def create_container(
    container_data: ContainerCreate,
    start: bool = Query(False, description="Start container after creation"),
    current_user: User = Depends(get_current_user)
):
    """Create a new container"""
    # Security check: privileged containers require admin role
    if container_data.privileged:
        if current_user.role != UserRole.ADMIN.value:
            logger.warning(
                f"User {current_user.username} attempted to create privileged container "
                f"'{container_data.name}' without admin privileges"
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin privileges required to create privileged containers"
            )
        logger.info(
            f"Admin {current_user.username} creating privileged container: {container_data.name}"
        )
    try:
        # Convert port mappings
        ports = {}
        for port in container_data.ports:
            key = f"{port.container_port}/{port.protocol}"
            ports[key] = port.host_port
        
        # Convert volume mounts
        volumes = {}
        for vol in container_data.volumes:
            volumes[vol.host_path] = {
                "bind": vol.container_path,
                "mode": vol.mode
            }
        
        # Convert environment variables
        environment = [f"{env.key}={env.value}" for env in container_data.environment]
        
        # Prepare restart policy
        restart_policy = None
        if container_data.restart_policy != "no":
            restart_policy = {"Name": container_data.restart_policy}
            if container_data.restart_policy == "on-failure":
                restart_policy["MaximumRetryCount"] = 5
        
        # Resource limits
        cpu_limit = None
        memory_limit = None
        if container_data.resources:
            cpu_limit = container_data.resources.cpu_limit
            memory_limit = container_data.resources.memory_limit
        
        container = docker_service.create_container(
            name=container_data.name,
            image=container_data.image,
            command=container_data.command,
            entrypoint=container_data.entrypoint,
            ports=ports if ports else None,
            volumes=volumes if volumes else None,
            environment=environment if environment else None,
            network=container_data.network,
            restart_policy=restart_policy,
            labels=container_data.labels if container_data.labels else None,
            cpu_limit=cpu_limit,
            memory_limit=memory_limit,
            privileged=container_data.privileged,
            hostname=container_data.hostname,
            working_dir=container_data.working_dir,
            user=container_data.user
        )
        
        if start:
            docker_service.start_container(container["id"])
            container = docker_service.get_container(container["id"])
        
        return container
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/{container_id}", response_model=ContainerResponse)
async def get_container(
    container_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get container details"""
    try:
        return docker_service.get_container(container_id)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Container not found: {e}")


@router.post("/{container_id}/start")
async def start_container(
    container_id: str,
    current_user: User = Depends(get_current_user)
):
    """Start a container"""
    try:
        docker_service.start_container(container_id)
        return {"message": "Container started"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{container_id}/stop")
async def stop_container(
    container_id: str,
    timeout: int = Query(10, description="Timeout in seconds"),
    current_user: User = Depends(get_current_user)
):
    """Stop a container"""
    try:
        docker_service.stop_container(container_id, timeout=timeout)
        return {"message": "Container stopped"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{container_id}/restart")
async def restart_container(
    container_id: str,
    timeout: int = Query(10, description="Timeout in seconds"),
    current_user: User = Depends(get_current_user)
):
    """Restart a container"""
    try:
        docker_service.restart_container(container_id, timeout=timeout)
        return {"message": "Container restarted"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{container_id}/pause")
async def pause_container(
    container_id: str,
    current_user: User = Depends(get_current_user)
):
    """Pause a container"""
    try:
        docker_service.pause_container(container_id)
        return {"message": "Container paused"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{container_id}/unpause")
async def unpause_container(
    container_id: str,
    current_user: User = Depends(get_current_user)
):
    """Unpause a container"""
    try:
        docker_service.unpause_container(container_id)
        return {"message": "Container unpaused"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.delete("/{container_id}")
async def remove_container(
    container_id: str,
    force: bool = Query(False, description="Force removal"),
    volumes: bool = Query(False, description="Remove associated volumes"),
    current_user: User = Depends(get_current_user)
):
    """Remove a container"""
    try:
        docker_service.remove_container(container_id, force=force, v=volumes)
        return {"message": "Container removed"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.put("/{container_id}/rename")
async def rename_container(
    container_id: str,
    data: ContainerRename,
    current_user: User = Depends(get_current_user)
):
    """Rename a container"""
    try:
        docker_service.rename_container(container_id, data.name)
        return {"message": f"Container renamed to {data.name}"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{container_id}/logs")
async def get_container_logs(
    container_id: str,
    tail: int = Query(100, description="Number of lines"),
    timestamps: bool = Query(False, description="Show timestamps"),
    current_user: User = Depends(get_current_user)
):
    """Get container logs"""
    try:
        logs = list(docker_service.get_container_logs(
            container_id,
            tail=tail,
            timestamps=timestamps
        ))
        return {"logs": "".join(logs)}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{container_id}/logs/stream")
async def stream_container_logs(
    container_id: str,
    tail: int = Query(100, description="Number of lines"),
    timestamps: bool = Query(False, description="Show timestamps"),
    current_user: User = Depends(get_current_user)
):
    """Stream container logs"""
    def generate():
        for line in docker_service.get_container_logs(
            container_id,
            tail=tail,
            timestamps=timestamps,
            follow=True
        ):
            yield f"data: {json.dumps({'log': line})}\n\n"
    
    return StreamingResponse(
        generate(),
        media_type="text/event-stream"
    )


@router.get("/{container_id}/stats", response_model=ContainerStats)
async def get_container_stats(
    container_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get container resource statistics"""
    try:
        stats = docker_service.get_container_stats(container_id)
        return stats
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{container_id}/inspect")
async def inspect_container(
    container_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get full container inspection data"""
    try:
        container = docker_service.get_container(container_id)
        return container.get("raw", container)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
