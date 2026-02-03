"""
Stack schemas for Docker Compose deployments
"""
from pydantic import BaseModel, Field
from typing import Optional, Dict, List
from datetime import datetime


class StackCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, pattern=r'^[a-zA-Z0-9][a-zA-Z0-9_.-]*$')
    compose_content: str = Field(..., min_length=1)
    description: Optional[str] = None


class StackUpdate(BaseModel):
    compose_content: Optional[str] = None
    description: Optional[str] = None


class StackService(BaseModel):
    name: str
    image: str
    replicas: int = 1
    ports: List[str] = []
    status: str = "unknown"


class StackResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    status: str
    is_from_marketplace: bool
    marketplace_app_id: Optional[str] = None
    services: List[StackService] = []
    containers: List[str] = []
    created_at: datetime
    updated_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


class StackListResponse(BaseModel):
    stacks: List[StackResponse]
    total: int


class ComposeValidation(BaseModel):
    valid: bool
    errors: List[str] = []
    warnings: List[str] = []
    services: List[str] = []
