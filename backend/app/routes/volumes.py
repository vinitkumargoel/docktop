"""
Volume management routes
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query

from app.middleware.auth import get_current_user
from app.models.user import User
from app.services.docker_service import docker_service
from app.schemas.volume import VolumeCreate, VolumeResponse, VolumeListResponse

router = APIRouter(prefix="/api/volumes", tags=["Volumes"])


@router.get("", response_model=VolumeListResponse)
async def list_volumes(
    current_user: User = Depends(get_current_user)
):
    """List all volumes"""
    volumes = docker_service.list_volumes()
    return VolumeListResponse(volumes=volumes, total=len(volumes))


@router.post("", response_model=VolumeResponse, status_code=status.HTTP_201_CREATED)
async def create_volume(
    data: VolumeCreate,
    current_user: User = Depends(get_current_user)
):
    """Create a new volume"""
    try:
        volume = docker_service.create_volume(
            name=data.name,
            driver=data.driver,
            driver_opts=data.driver_opts if data.driver_opts else None,
            labels=data.labels if data.labels else None
        )
        return volume
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{volume_name}", response_model=VolumeResponse)
async def get_volume(
    volume_name: str,
    current_user: User = Depends(get_current_user)
):
    """Get volume details"""
    try:
        return docker_service.get_volume(volume_name)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.delete("/{volume_name}")
async def remove_volume(
    volume_name: str,
    force: bool = Query(False, description="Force removal"),
    current_user: User = Depends(get_current_user)
):
    """Remove a volume"""
    try:
        docker_service.remove_volume(volume_name, force=force)
        return {"message": "Volume removed"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/prune")
async def prune_volumes(
    current_user: User = Depends(get_current_user)
):
    """Prune unused volumes"""
    try:
        result = docker_service.prune_volumes()
        return {
            "space_reclaimed": result.get("SpaceReclaimed", 0),
            "volumes_deleted": len(result.get("VolumesDeleted", []) or [])
        }
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
