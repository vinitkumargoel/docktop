"""
Marketplace routes
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional

from app.database import get_db
from app.middleware.auth import get_current_user
from app.models.user import User
from app.models.stack import Stack
from app.services.marketplace_service import marketplace_service
from app.schemas.marketplace import (
    MarketplaceApp, MarketplaceListResponse, MarketplaceDeploy, DeploymentResponse
)
from app.routes.stacks import deploy_stack_compose, get_stack_status

router = APIRouter(prefix="/api/marketplace", tags=["Marketplace"])


@router.get("/apps", response_model=MarketplaceListResponse)
async def list_apps(
    category: Optional[str] = Query(None, description="Filter by category"),
    current_user: User = Depends(get_current_user)
):
    """List all marketplace apps"""
    apps = marketplace_service.list_apps(category=category)
    categories = marketplace_service.get_categories()
    
    return MarketplaceListResponse(
        apps=apps,
        categories=categories,
        total=len(apps)
    )


@router.get("/apps/{app_id}", response_model=MarketplaceApp)
async def get_app(
    app_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get app details"""
    app = marketplace_service.get_app(app_id)
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="App not found")
    return app


@router.post("/deploy", response_model=DeploymentResponse)
async def deploy_app(
    data: MarketplaceDeploy,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Deploy a marketplace app"""
    app = marketplace_service.get_app(data.app_id)
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="App not found")
    
    # Render compose with user values
    try:
        compose_content = marketplace_service.render_compose(
            app_id=data.app_id,
            env_values=data.env_values,
            port_mappings=data.port_mappings,
            volume_mappings=data.volume_mappings
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    
    # Create stack record
    stack = Stack(
        name=data.stack_name,
        compose_content=compose_content,
        description=f"Deployed from marketplace: {app.name}",
        is_from_marketplace=True,
        marketplace_app_id=data.app_id,
        status="deploying"
    )
    db.add(stack)
    await db.commit()
    await db.refresh(stack)
    
    # Deploy stack
    try:
        await deploy_stack_compose(data.stack_name, compose_content)
        stack.status = "running"
        await db.commit()
    except Exception as e:
        stack.status = "failed"
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to deploy: {str(e)}"
        )
    
    # Build access info
    access_info = {}
    for port in app.ports:
        host_port = data.port_mappings.get(str(port.container_port), port.host_port)
        access_info[port.description or f"Port {port.container_port}"] = f"http://localhost:{host_port}"
    
    return DeploymentResponse(
        stack_id=stack.id,
        stack_name=stack.name,
        status="success",
        access_info=access_info,
        default_credentials=app.default_credentials
    )


@router.get("/categories")
async def list_categories(
    current_user: User = Depends(get_current_user)
):
    """List all app categories"""
    return {"categories": marketplace_service.get_categories()}


@router.post("/reload")
async def reload_templates(
    current_user: User = Depends(get_current_user)
):
    """Reload marketplace templates from disk"""
    marketplace_service.reload_templates()
    return {"message": "Templates reloaded"}
