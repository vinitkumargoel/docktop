"""
Volume schemas for API validation
"""
from pydantic import BaseModel, Field
from typing import Optional, Dict, List
from datetime import datetime


class VolumeCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    driver: str = "local"
    driver_opts: Dict[str, str] = {}
    labels: Dict[str, str] = {}


class VolumeResponse(BaseModel):
    name: str
    driver: str
    mountpoint: str
    created: datetime
    scope: str
    labels: Dict[str, str] = {}
    options: Dict[str, str] = {}
    status: Optional[Dict[str, str]] = None


class VolumeListResponse(BaseModel):
    volumes: List[VolumeResponse]
    total: int


class VolumeUsage(BaseModel):
    name: str
    size: Optional[int] = None
    ref_count: int = 0
    containers: List[str] = []


class FileInfo(BaseModel):
    name: str
    path: str
    is_dir: bool
    size: int
    modified: datetime
    permissions: str


class VolumeBrowseResponse(BaseModel):
    path: str
    files: List[FileInfo]
