"""
Image management routes
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from fastapi.responses import StreamingResponse
from typing import Optional
import json

from app.middleware.auth import get_current_user
from app.models.user import User
from app.services.docker_service import docker_service
from app.schemas.image import (
    ImagePull, ImageTag, ImageResponse, ImageListResponse,
    ImageSearchResult, ImageHistoryResponse
)

router = APIRouter(prefix="/api/images", tags=["Images"])


@router.get("", response_model=ImageListResponse)
async def list_images(
    all: bool = Query(False, description="Show all images including intermediate"),
    current_user: User = Depends(get_current_user)
):
    """List all images"""
    images = docker_service.list_images(all=all)
    return ImageListResponse(images=images, total=len(images))


@router.get("/search")
async def search_images(
    term: str = Query(..., description="Search term"),
    limit: int = Query(25, description="Max results"),
    current_user: User = Depends(get_current_user)
):
    """Search Docker Hub for images"""
    results = docker_service.search_images(term, limit=limit)
    return {"results": results, "total": len(results)}


@router.post("/pull")
async def pull_image(
    data: ImagePull,
    current_user: User = Depends(get_current_user)
):
    """Pull an image from registry"""
    def generate():
        auth_config = None
        if data.username and data.password:
            auth_config = {
                "username": data.username,
                "password": data.password
            }
            if data.registry:
                auth_config["serveraddress"] = data.registry
        
        for line in docker_service.pull_image(
            data.image,
            tag=data.tag,
            auth_config=auth_config
        ):
            yield f"data: {json.dumps(line)}\n\n"
    
    return StreamingResponse(
        generate(),
        media_type="text/event-stream"
    )


@router.get("/{image_id}", response_model=ImageResponse)
async def get_image(
    image_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get image details"""
    try:
        return docker_service.get_image(image_id)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.delete("/{image_id}")
async def remove_image(
    image_id: str,
    force: bool = Query(False, description="Force removal"),
    current_user: User = Depends(get_current_user)
):
    """Remove an image"""
    try:
        docker_service.remove_image(image_id, force=force)
        return {"message": "Image removed"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{image_id}/tag")
async def tag_image(
    image_id: str,
    data: ImageTag,
    current_user: User = Depends(get_current_user)
):
    """Tag an image"""
    try:
        docker_service.tag_image(image_id, data.repository, tag=data.tag)
        return {"message": f"Image tagged as {data.repository}:{data.tag}"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{image_id}/history")
async def get_image_history(
    image_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get image layer history"""
    try:
        history = docker_service.get_image_history(image_id)
        return {"layers": history}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/prune")
async def prune_images(
    dangling: bool = Query(True, description="Remove only dangling images"),
    current_user: User = Depends(get_current_user)
):
    """Prune unused images"""
    try:
        filters = {"dangling": dangling} if dangling else None
        result = docker_service.prune_images(filters=filters)
        return {
            "space_reclaimed": result.get("SpaceReclaimed", 0),
            "images_deleted": len(result.get("ImagesDeleted", []) or [])
        }
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
