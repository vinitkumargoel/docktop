"""
System schemas
"""
from pydantic import BaseModel
from typing import Optional, Dict, List
from datetime import datetime


class DockerVersion(BaseModel):
    version: str
    api_version: str
    min_api_version: str
    git_commit: str
    go_version: str
    os: str
    arch: str
    kernel_version: str
    build_time: Optional[str] = None


class DockerInfo(BaseModel):
    id: str
    name: str
    containers: int
    containers_running: int
    containers_paused: int
    containers_stopped: int
    images: int
    driver: str
    memory_total: int
    cpus: int
    operating_system: str
    os_type: str
    architecture: str
    kernel_version: str
    docker_root_dir: str
    server_version: str
    swarm_active: bool


class DiskUsage(BaseModel):
    images_size: int
    images_count: int
    containers_size: int
    containers_count: int
    volumes_size: int
    volumes_count: int
    build_cache_size: int
    total_size: int


class PruneResult(BaseModel):
    space_reclaimed: int
    items_deleted: int
    details: List[str] = []


class SystemStats(BaseModel):
    cpu_percent: float
    memory_used: int
    memory_total: int
    memory_percent: float
    disk_used: int
    disk_total: int
    disk_percent: float
    network_rx_bytes: int
    network_tx_bytes: int
    uptime: int


class ActivityLogEntry(BaseModel):
    id: int
    user: Optional[str] = None
    action: str
    resource_type: str
    resource_name: Optional[str] = None
    details: Optional[str] = None
    timestamp: datetime


class DashboardStats(BaseModel):
    containers_total: int
    containers_running: int
    containers_stopped: int
    containers_paused: int
    images_total: int
    images_size: int
    volumes_total: int
    networks_total: int
    system_stats: SystemStats
    recent_activity: List[ActivityLogEntry] = []
    top_containers: List[Dict] = []
