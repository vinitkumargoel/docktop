"""
Container schemas for API validation
"""
from pydantic import BaseModel, Field
from typing import Optional, Dict, List, Any
from datetime import datetime


class PortMapping(BaseModel):
    host_port: str
    container_port: str
    protocol: str = "tcp"


class VolumeMount(BaseModel):
    host_path: str
    container_path: str
    mode: str = "rw"  # rw or ro


class EnvironmentVariable(BaseModel):
    key: str
    value: str


class ResourceLimits(BaseModel):
    cpu_limit: Optional[float] = None  # Number of CPUs
    memory_limit: Optional[str] = None  # e.g., "512m", "1g"
    cpu_reservation: Optional[float] = None
    memory_reservation: Optional[str] = None


class ContainerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    image: str = Field(..., min_length=1)
    command: Optional[str] = None
    entrypoint: Optional[str] = None
    ports: List[PortMapping] = []
    volumes: List[VolumeMount] = []
    environment: List[EnvironmentVariable] = []
    network: Optional[str] = None
    restart_policy: str = "no"  # no, always, on-failure, unless-stopped
    labels: Dict[str, str] = {}
    resources: Optional[ResourceLimits] = None
    privileged: bool = False
    hostname: Optional[str] = None
    working_dir: Optional[str] = None
    user: Optional[str] = None


class ContainerRename(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)


class ContainerExec(BaseModel):
    command: str = Field(..., min_length=1)
    workdir: Optional[str] = None
    user: Optional[str] = None
    tty: bool = True
    stdin: bool = True


class ContainerStats(BaseModel):
    cpu_percent: float
    memory_usage: int
    memory_limit: int
    memory_percent: float
    network_rx: int
    network_tx: int
    block_read: int
    block_write: int
    pids: int


class ContainerPort(BaseModel):
    container_port: int
    host_ip: Optional[str] = None
    host_port: Optional[int] = None
    protocol: str = "tcp"


class ContainerMount(BaseModel):
    type: str
    source: str
    destination: str
    mode: str
    rw: bool


class ContainerResponse(BaseModel):
    id: str
    short_id: str
    name: str
    image: str
    image_id: str
    status: str
    state: str  # running, exited, paused, restarting, dead
    created: datetime
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    ports: List[ContainerPort] = []
    mounts: List[ContainerMount] = []
    networks: List[str] = []
    labels: Dict[str, str] = {}
    command: Optional[str] = None
    platform: Optional[str] = None


class ContainerListResponse(BaseModel):
    containers: List[ContainerResponse]
    total: int
    page: int = 1
    per_page: int = 50
    pages: int = 1


class ContainerLogsRequest(BaseModel):
    tail: int = 100
    since: Optional[str] = None
    until: Optional[str] = None
    timestamps: bool = False
    follow: bool = False
