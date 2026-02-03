"""
Token models for authentication
"""
from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey
from sqlalchemy.sql import func
from app.database import Base
import uuid


class TokenBlacklist(Base):
    """
    Store revoked tokens to prevent reuse.
    Tokens are added here when a user logs out.
    """
    __tablename__ = "token_blacklist"
    
    id = Column(Integer, primary_key=True, index=True)
    jti = Column(String(255), unique=True, index=True, nullable=False)  # JWT ID
    token_type = Column(String(20), nullable=False)  # "access" or "refresh"
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    revoked_at = Column(DateTime(timezone=True), server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=False)  # When token would naturally expire
    reason = Column(String(255), nullable=True)  # Why it was revoked (logout, password_change, etc.)
    
    def __repr__(self):
        return f"<TokenBlacklist {self.jti}>"


class RefreshToken(Base):
    """
    Store active refresh tokens for tracking and rotation.
    Implements refresh token rotation with token families for theft detection.
    """
    __tablename__ = "refresh_tokens"
    
    id = Column(Integer, primary_key=True, index=True)
    token_hash = Column(String(255), unique=True, index=True, nullable=False)  # SHA256 hash of token
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    family_id = Column(String(255), index=True, nullable=False)  # For detecting token theft
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    revoked = Column(Boolean, default=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    replaced_by = Column(String(255), nullable=True)  # Token that replaced this one
    ip_address = Column(String(45), nullable=True)  # IPv6 max length
    user_agent = Column(String(500), nullable=True)
    
    def __repr__(self):
        return f"<RefreshToken family={self.family_id}>"


def generate_token_family_id() -> str:
    """Generate a unique family ID for token rotation tracking"""
    return str(uuid.uuid4())
