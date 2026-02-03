"""
Image schemas for API validation
"""
from pydantic import BaseModel, Field
from typing import Optional, Dict, List
from datetime import datetime


class ImagePull(BaseModel):
    image: str = Field(..., min_length=1)
    tag: str = "latest"
    registry: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None


class ImageTag(BaseModel):
    repository: str = Field(..., min_length=1)
    tag: str = "latest"


class ImageBuild(BaseModel):
    tag: str = Field(..., min_length=1)
    dockerfile: str = "Dockerfile"
    nocache: bool = False
    pull: bool = False
    labels: Dict[str, str] = {}
    buildargs: Dict[str, str] = {}


class ImageSearch(BaseModel):
    term: str = Field(..., min_length=1)
    limit: int = 25


class ImageSearchResult(BaseModel):
    name: str
    description: Optional[str] = None
    star_count: int = 0
    is_official: bool = False
    is_automated: bool = False


class ImageLayer(BaseModel):
    id: str
    created: datetime
    created_by: Optional[str] = None
    size: int
    comment: Optional[str] = None


class ImageResponse(BaseModel):
    id: str
    short_id: str
    tags: List[str]
    size: int
    virtual_size: int
    created: datetime
    architecture: Optional[str] = None
    os: Optional[str] = None
    author: Optional[str] = None
    labels: Dict[str, str] = {}
    parent: Optional[str] = None
    

class ImageListResponse(BaseModel):
    images: List[ImageResponse]
    total: int


class ImageHistoryResponse(BaseModel):
    layers: List[ImageLayer]
