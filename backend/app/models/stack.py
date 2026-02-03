"""
Stack model for Docker Compose deployments
"""
from sqlalchemy import Column, Integer, String, DateTime, Text, Boolean
from sqlalchemy.sql import func
from app.database import Base


class Stack(Base):
    __tablename__ = "stacks"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True, nullable=False)
    compose_content = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(20), default="stopped")  # running, stopped, partial
    is_from_marketplace = Column(Boolean, default=False)
    marketplace_app_id = Column(String(50), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    def __repr__(self):
        return f"<Stack {self.name}>"
