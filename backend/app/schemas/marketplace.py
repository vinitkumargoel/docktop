"""
Marketplace schemas
"""
from pydantic import BaseModel, Field
from typing import Optional, Dict, List


class EnvVariable(BaseModel):
    name: str
    label: str
    description: Optional[str] = None
    default: Optional[str] = None
    required: bool = False
    type: str = "text"  # text, password, number, select
    options: List[str] = []  # for select type


class PortConfig(BaseModel):
    container_port: int
    host_port: int
    protocol: str = "tcp"
    description: Optional[str] = None


class VolumeConfig(BaseModel):
    container_path: str
    description: Optional[str] = None
    required: bool = False


class MarketplaceApp(BaseModel):
    id: str
    name: str
    description: str
    long_description: Optional[str] = None
    category: str
    logo: Optional[str] = None
    website: Optional[str] = None
    documentation: Optional[str] = None
    version: str = "latest"
    popularity: int = 0
    env_variables: List[EnvVariable] = []
    ports: List[PortConfig] = []
    volumes: List[VolumeConfig] = []
    default_credentials: Optional[Dict[str, str]] = None
    compose_template: str


class MarketplaceListResponse(BaseModel):
    apps: List[MarketplaceApp]
    categories: List[str]
    total: int


class MarketplaceDeploy(BaseModel):
    app_id: str
    stack_name: str = Field(..., min_length=1, max_length=100)
    env_values: Dict[str, str] = {}
    port_mappings: Dict[str, int] = {}  # container_port -> host_port
    volume_mappings: Dict[str, str] = {}  # container_path -> host_path


class DeploymentProgress(BaseModel):
    step: str
    status: str  # pending, running, completed, failed
    message: Optional[str] = None
    progress: int = 0  # 0-100


class DeploymentResponse(BaseModel):
    stack_id: int
    stack_name: str
    status: str
    access_info: Optional[Dict[str, str]] = None
    default_credentials: Optional[Dict[str, str]] = None
