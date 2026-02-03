"""
Docker service - Core Docker operations
"""
import docker
from docker.errors import DockerException, NotFound, APIError, ImageNotFound
from typing import Optional, Dict, List, Any, Generator
from datetime import datetime
import json
import logging

from app.config import settings

logger = logging.getLogger(__name__)


class DockerService:
    """Service for interacting with Docker Engine API"""
    
    def __init__(self):
        self._client = None
    
    @property
    def client(self) -> docker.DockerClient:
        """Get or create Docker client"""
        if self._client is None:
            try:
                # Use from_env() which properly handles the Docker socket
                # This works better with Docker SDK 7.x
                self._client = docker.from_env()
            except DockerException as e:
                logger.error(f"Failed to connect to Docker: {e}")
                raise
        return self._client
    
    def ping(self) -> bool:
        """Check if Docker is available"""
        try:
            self.client.ping()
            return True
        except Exception:
            return False
    
    # ==================== Container Operations ====================
    
    def list_containers(self, all: bool = True, filters: Dict = None) -> List[Dict]:
        """List all containers"""
        containers = self.client.containers.list(all=all, filters=filters)
        return [self._format_container(c) for c in containers]
    
    def get_container(self, container_id: str) -> Dict:
        """Get container details"""
        container = self.client.containers.get(container_id)
        return self._format_container(container, detailed=True)
    
    def create_container(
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
        """Create a new container"""
        try:
            container = self.client.containers.create(
                image=image,
                name=name,
                command=command,
                entrypoint=entrypoint,
                ports=ports,
                volumes=volumes,
                environment=environment,
                network=network,
                restart_policy=restart_policy,
                labels=labels,
                nano_cpus=int(cpu_limit * 1e9) if cpu_limit else None,
                mem_limit=memory_limit,
                privileged=privileged,
                hostname=hostname,
                working_dir=working_dir,
                user=user,
                detach=True,
            )
            return self._format_container(container)
        except ImageNotFound:
            raise ValueError(f"Image '{image}' not found. Please pull it first.")
        except APIError as e:
            raise ValueError(f"Failed to create container: {e.explanation}")
    
    def start_container(self, container_id: str) -> bool:
        """Start a container"""
        container = self.client.containers.get(container_id)
        container.start()
        return True
    
    def stop_container(self, container_id: str, timeout: int = 10) -> bool:
        """Stop a container"""
        container = self.client.containers.get(container_id)
        container.stop(timeout=timeout)
        return True
    
    def restart_container(self, container_id: str, timeout: int = 10) -> bool:
        """Restart a container"""
        container = self.client.containers.get(container_id)
        container.restart(timeout=timeout)
        return True
    
    def pause_container(self, container_id: str) -> bool:
        """Pause a container"""
        container = self.client.containers.get(container_id)
        container.pause()
        return True
    
    def unpause_container(self, container_id: str) -> bool:
        """Unpause a container"""
        container = self.client.containers.get(container_id)
        container.unpause()
        return True
    
    def remove_container(self, container_id: str, force: bool = False, v: bool = False) -> bool:
        """Remove a container"""
        container = self.client.containers.get(container_id)
        container.remove(force=force, v=v)
        return True
    
    def rename_container(self, container_id: str, new_name: str) -> bool:
        """Rename a container"""
        container = self.client.containers.get(container_id)
        container.rename(new_name)
        return True
    
    def get_container_logs(
        self,
        container_id: str,
        tail: int = 100,
        since: Optional[str] = None,
        until: Optional[str] = None,
        timestamps: bool = False,
        follow: bool = False
    ) -> Generator[str, None, None]:
        """Get container logs (generator for streaming)"""
        container = self.client.containers.get(container_id)
        
        logs = container.logs(
            tail=tail,
            since=since,
            until=until,
            timestamps=timestamps,
            follow=follow,
            stream=True
        )
        
        for line in logs:
            yield line.decode('utf-8', errors='replace')
    
    def get_container_stats(self, container_id: str, stream: bool = False) -> Dict:
        """Get container resource stats"""
        container = self.client.containers.get(container_id)
        stats = container.stats(stream=stream)
        
        if stream:
            return stats
        
        return self._format_stats(stats)
    
    def exec_in_container(
        self,
        container_id: str,
        command: str,
        workdir: Optional[str] = None,
        user: Optional[str] = None,
        tty: bool = True,
        stdin: bool = True
    ):
        """Execute command in container"""
        container = self.client.containers.get(container_id)
        exec_result = container.exec_run(
            cmd=command,
            workdir=workdir,
            user=user,
            tty=tty,
            stdin=stdin,
            stream=True,
            demux=True
        )
        return exec_result
    
    def create_exec(
        self,
        container_id: str,
        command: str = "/bin/sh",
        tty: bool = True,
        stdin: bool = True
    ):
        """Create an exec instance for interactive terminal"""
        container = self.client.containers.get(container_id)
        exec_id = self.client.api.exec_create(
            container.id,
            command,
            tty=tty,
            stdin=stdin
        )
        return exec_id
    
    def start_exec(self, exec_id: str, tty: bool = True):
        """Start an exec instance"""
        return self.client.api.exec_start(exec_id, tty=tty, stream=True, socket=True)
    
    # ==================== Image Operations ====================
    
    def list_images(self, all: bool = False, filters: Dict = None) -> List[Dict]:
        """List all images"""
        images = self.client.images.list(all=all, filters=filters)
        return [self._format_image(img) for img in images]
    
    def get_image(self, image_id: str) -> Dict:
        """Get image details"""
        image = self.client.images.get(image_id)
        return self._format_image(image, detailed=True)
    
    def pull_image(self, repository: str, tag: str = "latest", auth_config: Dict = None):
        """Pull image from registry (generator for progress)"""
        for line in self.client.api.pull(repository, tag=tag, stream=True, decode=True, auth_config=auth_config):
            yield line
    
    def remove_image(self, image_id: str, force: bool = False, noprune: bool = False) -> bool:
        """Remove an image"""
        self.client.images.remove(image_id, force=force, noprune=noprune)
        return True
    
    def tag_image(self, image_id: str, repository: str, tag: str = "latest") -> bool:
        """Tag an image"""
        image = self.client.images.get(image_id)
        image.tag(repository, tag=tag)
        return True
    
    def search_images(self, term: str, limit: int = 25) -> List[Dict]:
        """Search Docker Hub for images"""
        return self.client.images.search(term, limit=limit)
    
    def get_image_history(self, image_id: str) -> List[Dict]:
        """Get image layer history"""
        image = self.client.images.get(image_id)
        return image.history()
    
    def build_image(
        self,
        path: str = None,
        fileobj = None,
        tag: str = None,
        dockerfile: str = "Dockerfile",
        nocache: bool = False,
        pull: bool = False,
        labels: Dict = None,
        buildargs: Dict = None
    ):
        """Build image from Dockerfile (generator for progress)"""
        for line in self.client.api.build(
            path=path,
            fileobj=fileobj,
            tag=tag,
            dockerfile=dockerfile,
            nocache=nocache,
            pull=pull,
            labels=labels,
            buildargs=buildargs,
            decode=True
        ):
            yield line
    
    def prune_images(self, filters: Dict = None) -> Dict:
        """Prune unused images"""
        return self.client.images.prune(filters=filters)
    
    # ==================== Volume Operations ====================
    
    def list_volumes(self, filters: Dict = None) -> List[Dict]:
        """List all volumes"""
        volumes = self.client.volumes.list(filters=filters)
        return [self._format_volume(v) for v in volumes]
    
    def get_volume(self, volume_name: str) -> Dict:
        """Get volume details"""
        volume = self.client.volumes.get(volume_name)
        return self._format_volume(volume, detailed=True)
    
    def create_volume(
        self,
        name: str,
        driver: str = "local",
        driver_opts: Dict = None,
        labels: Dict = None
    ) -> Dict:
        """Create a new volume"""
        volume = self.client.volumes.create(
            name=name,
            driver=driver,
            driver_opts=driver_opts,
            labels=labels
        )
        return self._format_volume(volume)
    
    def remove_volume(self, volume_name: str, force: bool = False) -> bool:
        """Remove a volume"""
        volume = self.client.volumes.get(volume_name)
        volume.remove(force=force)
        return True
    
    def prune_volumes(self, filters: Dict = None) -> Dict:
        """Prune unused volumes"""
        return self.client.volumes.prune(filters=filters)
    
    # ==================== Network Operations ====================
    
    def list_networks(self, filters: Dict = None) -> List[Dict]:
        """List all networks"""
        networks = self.client.networks.list(filters=filters)
        return [self._format_network(n) for n in networks]
    
    def get_network(self, network_id: str) -> Dict:
        """Get network details"""
        network = self.client.networks.get(network_id)
        return self._format_network(network, detailed=True)
    
    def create_network(
        self,
        name: str,
        driver: str = "bridge",
        internal: bool = False,
        attachable: bool = True,
        ingress: bool = False,
        enable_ipv6: bool = False,
        ipam_config: Dict = None,
        options: Dict = None,
        labels: Dict = None
    ) -> Dict:
        """Create a new network"""
        ipam = None
        if ipam_config:
            pool = docker.types.IPAMPool(
                subnet=ipam_config.get('subnet'),
                gateway=ipam_config.get('gateway'),
                iprange=ipam_config.get('ip_range'),
                aux_addresses=ipam_config.get('aux_addresses')
            )
            ipam = docker.types.IPAMConfig(pool_configs=[pool])
        
        network = self.client.networks.create(
            name=name,
            driver=driver,
            internal=internal,
            attachable=attachable,
            ingress=ingress,
            enable_ipv6=enable_ipv6,
            ipam=ipam,
            options=options,
            labels=labels
        )
        return self._format_network(network)
    
    def remove_network(self, network_id: str) -> bool:
        """Remove a network"""
        network = self.client.networks.get(network_id)
        network.remove()
        return True
    
    def connect_container_to_network(
        self,
        network_id: str,
        container_id: str,
        ipv4_address: str = None,
        ipv6_address: str = None,
        aliases: List[str] = None
    ) -> bool:
        """Connect a container to a network"""
        network = self.client.networks.get(network_id)
        network.connect(
            container_id,
            ipv4_address=ipv4_address,
            ipv6_address=ipv6_address,
            aliases=aliases
        )
        return True
    
    def disconnect_container_from_network(
        self,
        network_id: str,
        container_id: str,
        force: bool = False
    ) -> bool:
        """Disconnect a container from a network"""
        network = self.client.networks.get(network_id)
        network.disconnect(container_id, force=force)
        return True
    
    def prune_networks(self, filters: Dict = None) -> Dict:
        """Prune unused networks"""
        return self.client.networks.prune(filters=filters)
    
    # ==================== System Operations ====================
    
    def get_info(self) -> Dict:
        """Get Docker system info"""
        info = self.client.info()
        return {
            'id': info.get('ID', ''),
            'name': info.get('Name', ''),
            'containers': info.get('Containers', 0),
            'containers_running': info.get('ContainersRunning', 0),
            'containers_paused': info.get('ContainersPaused', 0),
            'containers_stopped': info.get('ContainersStopped', 0),
            'images': info.get('Images', 0),
            'driver': info.get('Driver', ''),
            'memory_total': info.get('MemTotal', 0),
            'cpus': info.get('NCPU', 0),
            'operating_system': info.get('OperatingSystem', ''),
            'os_type': info.get('OSType', ''),
            'architecture': info.get('Architecture', ''),
            'kernel_version': info.get('KernelVersion', ''),
            'docker_root_dir': info.get('DockerRootDir', ''),
            'server_version': info.get('ServerVersion', ''),
            'swarm_active': info.get('Swarm', {}).get('LocalNodeState', '') == 'active'
        }
    
    def get_version(self) -> Dict:
        """Get Docker version"""
        version = self.client.version()
        return {
            'version': version.get('Version', ''),
            'api_version': version.get('ApiVersion', ''),
            'min_api_version': version.get('MinAPIVersion', ''),
            'git_commit': version.get('GitCommit', ''),
            'go_version': version.get('GoVersion', ''),
            'os': version.get('Os', ''),
            'arch': version.get('Arch', ''),
            'kernel_version': version.get('KernelVersion', ''),
            'build_time': version.get('BuildTime', '')
        }
    
    def get_disk_usage(self) -> Dict:
        """Get Docker disk usage"""
        df = self.client.df()
        
        images_size = sum(img.get('Size', 0) for img in df.get('Images', []))
        containers_size = sum(c.get('SizeRw', 0) for c in df.get('Containers', []))
        volumes_size = sum(v.get('UsageData', {}).get('Size', 0) for v in df.get('Volumes', []) if v.get('UsageData'))
        build_cache_size = sum(bc.get('Size', 0) for bc in df.get('BuildCache', []))
        
        return {
            'images_size': images_size,
            'images_count': len(df.get('Images', [])),
            'containers_size': containers_size,
            'containers_count': len(df.get('Containers', [])),
            'volumes_size': volumes_size,
            'volumes_count': len(df.get('Volumes', [])),
            'build_cache_size': build_cache_size,
            'total_size': images_size + containers_size + volumes_size + build_cache_size
        }
    
    def prune_system(self, volumes: bool = False) -> Dict:
        """Prune all unused Docker objects"""
        result = self.client.api.prune_builds()
        containers = self.client.containers.prune()
        networks = self.client.networks.prune()
        images = self.client.images.prune()
        
        space_reclaimed = (
            containers.get('SpaceReclaimed', 0) +
            images.get('SpaceReclaimed', 0)
        )
        
        if volumes:
            vols = self.client.volumes.prune()
            space_reclaimed += vols.get('SpaceReclaimed', 0)
        
        return {
            'space_reclaimed': space_reclaimed,
            'containers_deleted': len(containers.get('ContainersDeleted', [])),
            'images_deleted': len(images.get('ImagesDeleted', [])),
            'networks_deleted': len(networks.get('NetworksDeleted', []))
        }
    
    def events(self, filters: Dict = None):
        """Stream Docker events"""
        return self.client.events(filters=filters, decode=True)
    
    # ==================== Formatting Helpers ====================
    
    def _format_container(self, container, detailed: bool = False) -> Dict:
        """Format container object to dict"""
        attrs = container.attrs
        state = attrs.get('State', {})
        config = attrs.get('Config', {})
        network_settings = attrs.get('NetworkSettings', {})
        host_config = attrs.get('HostConfig', {})
        
        # Parse ports
        ports = []
        port_bindings = network_settings.get('Ports', {}) or {}
        for container_port, bindings in port_bindings.items():
            port_num, protocol = container_port.split('/')
            if bindings:
                for binding in bindings:
                    ports.append({
                        'container_port': int(port_num),
                        'host_ip': binding.get('HostIp', '0.0.0.0'),
                        'host_port': int(binding.get('HostPort', 0)),
                        'protocol': protocol
                    })
            else:
                ports.append({
                    'container_port': int(port_num),
                    'host_ip': None,
                    'host_port': None,
                    'protocol': protocol
                })
        
        # Parse mounts
        mounts = []
        for mount in attrs.get('Mounts', []):
            mounts.append({
                'type': mount.get('Type', ''),
                'source': mount.get('Source', ''),
                'destination': mount.get('Destination', ''),
                'mode': mount.get('Mode', ''),
                'rw': mount.get('RW', True)
            })
        
        # Parse networks
        networks = list((network_settings.get('Networks', {}) or {}).keys())
        
        result = {
            'id': container.id,
            'short_id': container.short_id,
            'name': container.name,
            'image': config.get('Image', ''),
            'image_id': attrs.get('Image', ''),
            'status': container.status,
            'state': state.get('Status', 'unknown'),
            'created': datetime.fromisoformat(attrs.get('Created', '').replace('Z', '+00:00')),
            'started_at': self._parse_datetime(state.get('StartedAt')),
            'finished_at': self._parse_datetime(state.get('FinishedAt')),
            'ports': ports,
            'mounts': mounts,
            'networks': networks,
            'labels': config.get('Labels', {}) or {},
            'command': ' '.join(config.get('Cmd', []) or []),
            'platform': attrs.get('Platform', '')
        }
        
        if detailed:
            result['env'] = config.get('Env', [])
            result['entrypoint'] = config.get('Entrypoint', [])
            result['working_dir'] = config.get('WorkingDir', '')
            result['user'] = config.get('User', '')
            result['hostname'] = config.get('Hostname', '')
            result['restart_policy'] = host_config.get('RestartPolicy', {})
            result['raw'] = attrs
        
        return result
    
    def _format_image(self, image, detailed: bool = False) -> Dict:
        """Format image object to dict"""
        attrs = image.attrs
        
        # Handle created datetime safely
        created_str = attrs.get('Created', '')
        if created_str:
            try:
                created = datetime.fromisoformat(created_str.replace('Z', '+00:00'))
            except (ValueError, TypeError):
                created = datetime.now()
        else:
            created = datetime.now()
        
        result = {
            'id': image.id,
            'short_id': image.short_id,
            'tags': image.tags,
            'size': attrs.get('Size', 0),
            'virtual_size': attrs.get('VirtualSize', 0),
            'created': created,
            'architecture': attrs.get('Architecture', ''),
            'os': attrs.get('Os', ''),
            'author': attrs.get('Author', ''),
            'labels': attrs.get('Config', {}).get('Labels', {}) or {},
            'parent': attrs.get('Parent', '')
        }
        
        if detailed:
            result['raw'] = attrs
        
        return result
    
    def _format_volume(self, volume, detailed: bool = False) -> Dict:
        """Format volume object to dict"""
        attrs = volume.attrs
        
        created_str = attrs.get('CreatedAt', '')
        if created_str:
            try:
                created = datetime.fromisoformat(created_str.replace('Z', '+00:00'))
            except:
                created = datetime.now()
        else:
            created = datetime.now()
        
        result = {
            'name': volume.name,
            'driver': attrs.get('Driver', 'local'),
            'mountpoint': attrs.get('Mountpoint', ''),
            'created': created,
            'scope': attrs.get('Scope', 'local'),
            'labels': attrs.get('Labels', {}) or {},
            'options': attrs.get('Options', {}) or {},
            'status': attrs.get('Status', None)
        }
        
        if detailed:
            result['raw'] = attrs
        
        return result
    
    def _format_network(self, network, detailed: bool = False) -> Dict:
        """Format network object to dict"""
        attrs = network.attrs
        ipam = attrs.get('IPAM', {})
        ipam_config = ipam.get('Config', [{}])[0] if ipam.get('Config') else {}
        
        # Get connected containers
        containers = []
        for container_id, container_info in attrs.get('Containers', {}).items():
            containers.append({
                'container_id': container_id,
                'container_name': container_info.get('Name', ''),
                'ipv4_address': container_info.get('IPv4Address', '').split('/')[0] if container_info.get('IPv4Address') else None,
                'ipv6_address': container_info.get('IPv6Address', '').split('/')[0] if container_info.get('IPv6Address') else None,
                'mac_address': container_info.get('MacAddress', '')
            })
        
        created_str = attrs.get('Created', '')
        if created_str:
            try:
                created = datetime.fromisoformat(created_str.replace('Z', '+00:00'))
            except:
                created = datetime.now()
        else:
            created = datetime.now()
        
        result = {
            'id': network.id,
            'short_id': network.short_id,
            'name': network.name,
            'driver': attrs.get('Driver', ''),
            'scope': attrs.get('Scope', ''),
            'internal': attrs.get('Internal', False),
            'attachable': attrs.get('Attachable', False),
            'ingress': attrs.get('Ingress', False),
            'enable_ipv6': attrs.get('EnableIPv6', False),
            'created': created,
            'subnet': ipam_config.get('Subnet', ''),
            'gateway': ipam_config.get('Gateway', ''),
            'ip_range': ipam_config.get('IPRange', ''),
            'containers': containers,
            'labels': attrs.get('Labels', {}) or {},
            'options': attrs.get('Options', {}) or {}
        }
        
        if detailed:
            result['raw'] = attrs
        
        return result
    
    def _format_stats(self, stats: Dict) -> Dict:
        """Format container stats"""
        cpu_delta = stats['cpu_stats']['cpu_usage']['total_usage'] - stats['precpu_stats']['cpu_usage']['total_usage']
        system_delta = stats['cpu_stats']['system_cpu_usage'] - stats['precpu_stats']['system_cpu_usage']
        cpu_count = stats['cpu_stats']['online_cpus']
        cpu_percent = (cpu_delta / system_delta) * cpu_count * 100.0 if system_delta > 0 else 0.0
        
        memory_usage = stats['memory_stats'].get('usage', 0)
        memory_limit = stats['memory_stats'].get('limit', 0)
        memory_percent = (memory_usage / memory_limit) * 100.0 if memory_limit > 0 else 0.0
        
        # Network I/O
        network_rx = 0
        network_tx = 0
        if 'networks' in stats:
            for iface in stats['networks'].values():
                network_rx += iface.get('rx_bytes', 0)
                network_tx += iface.get('tx_bytes', 0)
        
        # Block I/O
        block_read = 0
        block_write = 0
        if 'blkio_stats' in stats:
            for entry in stats['blkio_stats'].get('io_service_bytes_recursive', []) or []:
                if entry['op'] == 'read':
                    block_read += entry['value']
                elif entry['op'] == 'write':
                    block_write += entry['value']
        
        return {
            'cpu_percent': round(cpu_percent, 2),
            'memory_usage': memory_usage,
            'memory_limit': memory_limit,
            'memory_percent': round(memory_percent, 2),
            'network_rx': network_rx,
            'network_tx': network_tx,
            'block_read': block_read,
            'block_write': block_write,
            'pids': stats.get('pids_stats', {}).get('current', 0)
        }
    
    def _parse_datetime(self, dt_str: str) -> Optional[datetime]:
        """Parse Docker datetime string"""
        if not dt_str or dt_str == '0001-01-01T00:00:00Z':
            return None
        try:
            return datetime.fromisoformat(dt_str.replace('Z', '+00:00'))
        except:
            return None


# Singleton instance
docker_service = DockerService()
