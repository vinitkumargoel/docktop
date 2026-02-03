"""
Async Docker service wrapper - wraps synchronous Docker SDK calls with thread pool execution.
This prevents blocking the async event loop when making Docker API calls.
"""
from typing import Optional, Dict, List, Any, Generator
from functools import wraps
import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging

from app.services.docker_service import docker_service, DockerService

logger = logging.getLogger(__name__)

# Thread pool for Docker operations
# Size is limited to prevent overwhelming the Docker daemon
_docker_executor = ThreadPoolExecutor(max_workers=10, thread_name_prefix="docker-")


async def run_sync(func, *args, **kwargs):
    """Run a synchronous function in the thread pool executor"""
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(_docker_executor, lambda: func(*args, **kwargs))


class AsyncDockerService:
    """
    Async wrapper for DockerService.
    All methods are async and run Docker operations in a thread pool
    to avoid blocking the event loop.
    """
    
    def __init__(self, sync_service: DockerService = None):
        self._sync = sync_service or docker_service
    
    # ==================== Container Operations ====================
    
    async def list_containers(self, all: bool = True, filters: Dict = None) -> List[Dict]:
        """List all containers asynchronously"""
        return await run_sync(self._sync.list_containers, all=all, filters=filters)
    
    async def get_container(self, container_id: str) -> Dict:
        """Get container details asynchronously"""
        return await run_sync(self._sync.get_container, container_id)
    
    async def create_container(
        self,
        name: str,
        image: str,
        command: Optional[str] = None,
        entrypoint: Optional[str] = None,
        ports: Dict[str, Any] = None,
        volumes: Dict[str, Dict] = None,
        environment: List[str] = None,
        network: Optional[str] = None,
        restart_policy: Dict = None,
        labels: Dict[str, str] = None,
        cpu_limit: Optional[float] = None,
        memory_limit: Optional[str] = None,
        privileged: bool = False,
        hostname: Optional[str] = None,
        working_dir: Optional[str] = None,
        user: Optional[str] = None,
    ) -> Dict:
        """Create a new container asynchronously"""
        return await run_sync(
            self._sync.create_container,
            name=name,
            image=image,
            command=command,
            entrypoint=entrypoint,
            ports=ports,
            volumes=volumes,
            environment=environment,
            network=network,
            restart_policy=restart_policy,
            labels=labels,
            cpu_limit=cpu_limit,
            memory_limit=memory_limit,
            privileged=privileged,
            hostname=hostname,
            working_dir=working_dir,
            user=user,
        )
    
    async def start_container(self, container_id: str) -> None:
        """Start a container asynchronously"""
        return await run_sync(self._sync.start_container, container_id)
    
    async def stop_container(self, container_id: str, timeout: int = 10) -> None:
        """Stop a container asynchronously"""
        return await run_sync(self._sync.stop_container, container_id, timeout=timeout)
    
    async def restart_container(self, container_id: str, timeout: int = 10) -> None:
        """Restart a container asynchronously"""
        return await run_sync(self._sync.restart_container, container_id, timeout=timeout)
    
    async def pause_container(self, container_id: str) -> None:
        """Pause a container asynchronously"""
        return await run_sync(self._sync.pause_container, container_id)
    
    async def unpause_container(self, container_id: str) -> None:
        """Unpause a container asynchronously"""
        return await run_sync(self._sync.unpause_container, container_id)
    
    async def remove_container(
        self, container_id: str, force: bool = False, v: bool = False
    ) -> None:
        """Remove a container asynchronously"""
        return await run_sync(self._sync.remove_container, container_id, force=force, v=v)
    
    async def rename_container(self, container_id: str, name: str) -> None:
        """Rename a container asynchronously"""
        return await run_sync(self._sync.rename_container, container_id, name)
    
    async def get_container_stats(self, container_id: str, stream: bool = False) -> Dict:
        """Get container stats asynchronously"""
        return await run_sync(self._sync.get_container_stats, container_id, stream=stream)
    
    async def get_container_logs(
        self,
        container_id: str,
        tail: int = 100,
        since: str = None,
        until: str = None,
        timestamps: bool = False,
        follow: bool = False
    ) -> List[str]:
        """Get container logs asynchronously (non-streaming)"""
        logs = await run_sync(
            self._sync.get_container_logs,
            container_id,
            tail=tail,
            since=since,
            until=until,
            timestamps=timestamps,
            follow=False  # Don't follow for async - use streaming endpoint instead
        )
        return list(logs)
    
    # ==================== Image Operations ====================
    
    async def list_images(self, all: bool = False) -> List[Dict]:
        """List images asynchronously"""
        return await run_sync(self._sync.list_images, all=all)
    
    async def get_image(self, image_id: str) -> Dict:
        """Get image details asynchronously"""
        return await run_sync(self._sync.get_image, image_id)
    
    async def pull_image(
        self,
        repository: str,
        tag: str = "latest",
        auth_config: Dict = None
    ) -> Dict:
        """Pull an image asynchronously"""
        return await run_sync(
            self._sync.pull_image,
            repository=repository,
            tag=tag,
            auth_config=auth_config
        )
    
    async def remove_image(self, image_id: str, force: bool = False) -> None:
        """Remove an image asynchronously"""
        return await run_sync(self._sync.remove_image, image_id, force=force)
    
    async def tag_image(self, image_id: str, repository: str, tag: str = "latest") -> bool:
        """Tag an image asynchronously"""
        return await run_sync(self._sync.tag_image, image_id, repository, tag=tag)
    
    # ==================== Volume Operations ====================
    
    async def list_volumes(self) -> List[Dict]:
        """List volumes asynchronously"""
        return await run_sync(self._sync.list_volumes)
    
    async def create_volume(
        self, name: str, driver: str = "local", labels: Dict[str, str] = None
    ) -> Dict:
        """Create a volume asynchronously"""
        return await run_sync(self._sync.create_volume, name=name, driver=driver, labels=labels)
    
    async def remove_volume(self, name: str, force: bool = False) -> None:
        """Remove a volume asynchronously"""
        return await run_sync(self._sync.remove_volume, name, force=force)
    
    # ==================== Network Operations ====================
    
    async def list_networks(self) -> List[Dict]:
        """List networks asynchronously"""
        return await run_sync(self._sync.list_networks)
    
    async def create_network(
        self,
        name: str,
        driver: str = "bridge",
        internal: bool = False,
        labels: Dict[str, str] = None
    ) -> Dict:
        """Create a network asynchronously"""
        return await run_sync(
            self._sync.create_network,
            name=name,
            driver=driver,
            internal=internal,
            labels=labels
        )
    
    async def remove_network(self, network_id: str) -> None:
        """Remove a network asynchronously"""
        return await run_sync(self._sync.remove_network, network_id)
    
    # ==================== System Operations ====================
    
    async def get_system_info(self) -> Dict:
        """Get Docker system info asynchronously"""
        return await run_sync(self._sync.get_info)
    
    async def df(self) -> Dict:
        """Get disk usage asynchronously"""
        return await run_sync(self._sync.get_disk_usage)
    
    async def prune_containers(self) -> Dict:
        """Prune stopped containers asynchronously"""
        return await run_sync(self._sync.prune_containers)
    
    async def prune_images(self, all: bool = False) -> Dict:
        """Prune unused images asynchronously"""
        return await run_sync(self._sync.prune_images, all=all)
    
    async def prune_volumes(self) -> Dict:
        """Prune unused volumes asynchronously"""
        return await run_sync(self._sync.prune_volumes)
    
    async def prune_networks(self) -> Dict:
        """Prune unused networks asynchronously"""
        return await run_sync(self._sync.prune_networks)
    
    # ==================== Batch Operations ====================
    
    async def get_multiple_container_stats(
        self, container_ids: List[str]
    ) -> Dict[str, Dict]:
        """
        Get stats for multiple containers in parallel.
        Returns a dict mapping container_id to stats.
        """
        tasks = [
            self.get_container_stats(cid)
            for cid in container_ids
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        stats_map = {}
        for cid, result in zip(container_ids, results):
            if isinstance(result, Exception):
                logger.warning(f"Failed to get stats for container {cid}: {result}")
                stats_map[cid] = None
            else:
                stats_map[cid] = result
        
        return stats_map
    
    def ping(self) -> bool:
        """Synchronous ping - for startup checks"""
        return self._sync.ping()


# Default async service instance
async_docker_service = AsyncDockerService()
