"""
System routes
"""
from fastapi import APIRouter, Depends, HTTPException, status

from app.middleware.auth import get_current_user, get_admin_user
from app.models.user import User
from app.services.docker_service import docker_service
from app.schemas.system import DockerVersion, DockerInfo, DiskUsage, DashboardStats

router = APIRouter(prefix="/api/system", tags=["System"])


@router.get("/info", response_model=DockerInfo)
async def get_system_info(
    current_user: User = Depends(get_current_user)
):
    """Get Docker system information"""
    try:
        return docker_service.get_info()
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/version", response_model=DockerVersion)
async def get_docker_version(
    current_user: User = Depends(get_current_user)
):
    """Get Docker version"""
    try:
        return docker_service.get_version()
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/df", response_model=DiskUsage)
async def get_disk_usage(
    current_user: User = Depends(get_current_user)
):
    """Get Docker disk usage"""
    try:
        return docker_service.get_disk_usage()
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard_stats(
    current_user: User = Depends(get_current_user)
):
    """Get dashboard statistics"""
    try:
        info = docker_service.get_info()
        df = docker_service.get_disk_usage()
        
        # Get top containers by resource usage
        containers = docker_service.list_containers(all=False)
        top_containers = []
        for container in containers[:5]:
            try:
                stats = docker_service.get_container_stats(container['id'])
                top_containers.append({
                    'id': container['id'],
                    'name': container['name'],
                    'cpu_percent': stats['cpu_percent'],
                    'memory_percent': stats['memory_percent']
                })
            except:
                pass
        
        # Sort by CPU usage
        top_containers.sort(key=lambda x: x.get('cpu_percent', 0), reverse=True)
        
        return DashboardStats(
            containers_total=info['containers'],
            containers_running=info['containers_running'],
            containers_stopped=info['containers_stopped'],
            containers_paused=info['containers_paused'],
            images_total=info['images'],
            images_size=df['images_size'],
            volumes_total=df['volumes_count'],
            networks_total=len(docker_service.list_networks()),
            system_stats={
                'cpu_percent': 0,  # Would need psutil for host stats
                'memory_used': 0,
                'memory_total': info['memory_total'],
                'memory_percent': 0,
                'disk_used': df['total_size'],
                'disk_total': 0,
                'disk_percent': 0,
                'network_rx_bytes': 0,
                'network_tx_bytes': 0,
                'uptime': 0
            },
            top_containers=top_containers
        )
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post("/prune")
async def prune_system(
    containers: bool = True,
    images: bool = True,
    volumes: bool = False,
    networks: bool = True,
    current_user: User = Depends(get_admin_user)
):
    """Prune unused Docker resources"""
    try:
        result = docker_service.prune_system(volumes=volumes)
        return result
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/ping")
async def ping():
    """Health check endpoint"""
    docker_available = docker_service.ping()
    return {
        "status": "ok" if docker_available else "degraded",
        "docker": docker_available
    }
