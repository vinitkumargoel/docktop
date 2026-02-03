"""
Network schemas for API validation
"""
from pydantic import BaseModel, Field
from typing import Optional, Dict, List
from datetime import datetime


class IPAMConfig(BaseModel):
    subnet: Optional[str] = None
    gateway: Optional[str] = None
    ip_range: Optional[str] = None
    aux_addresses: Dict[str, str] = {}


class NetworkCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    driver: str = "bridge"  # bridge, overlay, macvlan, host, none
    internal: bool = False
    attachable: bool = True
    ingress: bool = False
    enable_ipv6: bool = False
    ipam_config: Optional[IPAMConfig] = None
    options: Dict[str, str] = {}
    labels: Dict[str, str] = {}


class NetworkConnect(BaseModel):
    container_id: str
    ipv4_address: Optional[str] = None
    ipv6_address: Optional[str] = None
    aliases: List[str] = []


class NetworkDisconnect(BaseModel):
    container_id: str
    force: bool = False


class ContainerEndpoint(BaseModel):
    container_id: str
    container_name: str
    ipv4_address: Optional[str] = None
    ipv6_address: Optional[str] = None
    mac_address: Optional[str] = None


class NetworkResponse(BaseModel):
    id: str
    short_id: str
    name: str
    driver: str
    scope: str
    internal: bool
    attachable: bool
    ingress: bool
    enable_ipv6: bool
    created: datetime
    subnet: Optional[str] = None
    gateway: Optional[str] = None
    ip_range: Optional[str] = None
    containers: List[ContainerEndpoint] = []
    labels: Dict[str, str] = {}
    options: Dict[str, str] = {}


class NetworkListResponse(BaseModel):
    networks: List[NetworkResponse]
    total: int
