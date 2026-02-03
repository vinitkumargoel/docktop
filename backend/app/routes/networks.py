"""
Network management routes
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query

from app.middleware.auth import get_current_user
from app.models.user import User
from app.services.docker_service import docker_service
from app.schemas.network import (
    NetworkCreate, NetworkConnect, NetworkDisconnect,
    NetworkResponse, NetworkListResponse
)

router = APIRouter(prefix="/api/networks", tags=["Networks"])


@router.get("", response_model=NetworkListResponse)
async def list_networks(
    current_user: User = Depends(get_current_user)
):
    """List all networks"""
    networks = docker_service.list_networks()
    return NetworkListResponse(networks=networks, total=len(networks))


@router.post("", response_model=NetworkResponse, status_code=status.HTTP_201_CREATED)
async def create_network(
    data: NetworkCreate,
    current_user: User = Depends(get_current_user)
):
    """Create a new network"""
    try:
        ipam_config = None
        if data.ipam_config:
            ipam_config = {
                "subnet": data.ipam_config.subnet,
                "gateway": data.ipam_config.gateway,
                "ip_range": data.ipam_config.ip_range,
                "aux_addresses": data.ipam_config.aux_addresses
            }
        
        network = docker_service.create_network(
            name=data.name,
            driver=data.driver,
            internal=data.internal,
            attachable=data.attachable,
            ingress=data.ingress,
            enable_ipv6=data.enable_ipv6,
            ipam_config=ipam_config,
            options=data.options if data.options else None,
            labels=data.labels if data.labels else None
        )
        return network
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{network_id}", response_model=NetworkResponse)
async def get_network(
    network_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get network details"""
    try:
        return docker_service.get_network(network_id)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.delete("/{network_id}")
async def remove_network(
    network_id: str,
    current_user: User = Depends(get_current_user)
):
    """Remove a network"""
    try:
        docker_service.remove_network(network_id)
        return {"message": "Network removed"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{network_id}/connect")
async def connect_container(
    network_id: str,
    data: NetworkConnect,
    current_user: User = Depends(get_current_user)
):
    """Connect a container to a network"""
    try:
        docker_service.connect_container_to_network(
            network_id=network_id,
            container_id=data.container_id,
            ipv4_address=data.ipv4_address,
            ipv6_address=data.ipv6_address,
            aliases=data.aliases if data.aliases else None
        )
        return {"message": "Container connected to network"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{network_id}/disconnect")
async def disconnect_container(
    network_id: str,
    data: NetworkDisconnect,
    current_user: User = Depends(get_current_user)
):
    """Disconnect a container from a network"""
    try:
        docker_service.disconnect_container_from_network(
            network_id=network_id,
            container_id=data.container_id,
            force=data.force
        )
        return {"message": "Container disconnected from network"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/prune")
async def prune_networks(
    current_user: User = Depends(get_current_user)
):
    """Prune unused networks"""
    try:
        result = docker_service.prune_networks()
        return {
            "networks_deleted": len(result.get("NetworksDeleted", []) or [])
        }
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
