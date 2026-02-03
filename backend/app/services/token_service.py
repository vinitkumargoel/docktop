"""
Token service for managing JWT tokens, blacklisting, and refresh token rotation
"""
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from jose import JWTError, jwt
import hashlib
import uuid
import logging

from app.config import settings
from app.models.token import TokenBlacklist, RefreshToken, generate_token_family_id
from app.schemas.user import TokenData

logger = logging.getLogger(__name__)


def hash_token(token: str) -> str:
    """Hash a token for secure storage"""
    return hashlib.sha256(token.encode()).hexdigest()


def generate_jti() -> str:
    """Generate a unique JWT ID"""
    return str(uuid.uuid4())


def create_access_token(
    data: dict, 
    expires_delta: Optional[timedelta] = None,
    jti: Optional[str] = None
) -> Tuple[str, str, datetime]:
    """
    Create JWT access token with JTI for blacklisting support.
    Returns (token, jti, expires_at)
    """
    to_encode = data.copy()
    jti = jti or generate_jti()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    )
    to_encode.update({
        "exp": expire, 
        "type": "access",
        "jti": jti
    })
    token = jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)
    return token, jti, expire


def create_refresh_token(
    data: dict,
    family_id: Optional[str] = None
) -> Tuple[str, str, str, datetime]:
    """
    Create JWT refresh token with family ID for rotation tracking.
    Returns (token, jti, family_id, expires_at)
    """
    to_encode = data.copy()
    jti = generate_jti()
    family_id = family_id or generate_token_family_id()
    expire = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expire_days)
    
    to_encode.update({
        "exp": expire, 
        "type": "refresh",
        "jti": jti,
        "family_id": family_id
    })
    token = jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)
    return token, jti, family_id, expire


def decode_token(token: str) -> Optional[dict]:
    """
    Decode and validate JWT token.
    Returns full payload or None if invalid.
    """
    try:
        payload = jwt.decode(
            token, 
            settings.secret_key, 
            algorithms=[settings.algorithm]
        )
        return payload
    except JWTError as e:
        logger.warning(f"JWT decode error: {type(e).__name__}")
        return None


def get_token_data(payload: dict) -> Optional[TokenData]:
    """Extract TokenData from decoded payload"""
    user_id = payload.get("sub")
    if user_id is None:
        return None
    
    return TokenData(
        user_id=int(user_id),
        username=payload.get("username"),
        role=payload.get("role")
    )


async def is_token_blacklisted(db: AsyncSession, jti: str) -> bool:
    """Check if a token JTI is in the blacklist"""
    result = await db.execute(
        select(TokenBlacklist).where(TokenBlacklist.jti == jti)
    )
    return result.scalar_one_or_none() is not None


async def blacklist_token(
    db: AsyncSession,
    jti: str,
    token_type: str,
    user_id: int,
    expires_at: datetime,
    reason: str = "logout"
) -> TokenBlacklist:
    """Add a token to the blacklist"""
    blacklisted = TokenBlacklist(
        jti=jti,
        token_type=token_type,
        user_id=user_id,
        expires_at=expires_at,
        reason=reason
    )
    db.add(blacklisted)
    await db.commit()
    logger.info(f"Token {jti[:8]}... blacklisted for user {user_id} (reason: {reason})")
    return blacklisted


async def store_refresh_token(
    db: AsyncSession,
    token: str,
    user_id: int,
    family_id: str,
    expires_at: datetime,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None
) -> RefreshToken:
    """Store a new refresh token"""
    token_hash = hash_token(token)
    refresh = RefreshToken(
        token_hash=token_hash,
        user_id=user_id,
        family_id=family_id,
        expires_at=expires_at,
        ip_address=ip_address,
        user_agent=user_agent
    )
    db.add(refresh)
    await db.commit()
    return refresh


async def validate_refresh_token(
    db: AsyncSession,
    token: str
) -> Tuple[bool, Optional[RefreshToken], Optional[str]]:
    """
    Validate a refresh token.
    Returns (is_valid, refresh_token_record, error_message)
    """
    token_hash = hash_token(token)
    
    result = await db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    refresh = result.scalar_one_or_none()
    
    if refresh is None:
        return False, None, "Token not found"
    
    if refresh.revoked:
        # Token was revoked - possible token theft!
        # Revoke all tokens in this family
        logger.warning(
            f"Revoked refresh token used! Family {refresh.family_id}. "
            "Possible token theft - revoking all family tokens."
        )
        await revoke_token_family(db, refresh.family_id)
        return False, None, "Token has been revoked - security alert"
    
    if datetime.now(timezone.utc) > refresh.expires_at:
        return False, None, "Token expired"
    
    return True, refresh, None


async def rotate_refresh_token(
    db: AsyncSession,
    old_refresh: RefreshToken,
    new_token: str,
    new_jti: str,
    new_expires_at: datetime,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None
) -> RefreshToken:
    """
    Rotate a refresh token - revoke old one and store new one.
    Maintains family_id for theft detection.
    """
    # Revoke the old token
    old_refresh.revoked = True
    old_refresh.revoked_at = datetime.now(timezone.utc)
    old_refresh.replaced_by = hash_token(new_token)
    
    # Store new token with same family
    new_refresh = await store_refresh_token(
        db,
        new_token,
        old_refresh.user_id,
        old_refresh.family_id,
        new_expires_at,
        ip_address,
        user_agent
    )
    
    await db.commit()
    return new_refresh


async def revoke_token_family(db: AsyncSession, family_id: str) -> int:
    """Revoke all tokens in a family (used for security incidents)"""
    result = await db.execute(
        select(RefreshToken).where(
            RefreshToken.family_id == family_id,
            RefreshToken.revoked == False
        )
    )
    tokens = result.scalars().all()
    
    now = datetime.now(timezone.utc)
    for token in tokens:
        token.revoked = True
        token.revoked_at = now
    
    await db.commit()
    logger.warning(f"Revoked {len(tokens)} tokens in family {family_id}")
    return len(tokens)


async def revoke_all_user_tokens(db: AsyncSession, user_id: int) -> int:
    """Revoke all refresh tokens for a user (e.g., password change, logout all)"""
    result = await db.execute(
        select(RefreshToken).where(
            RefreshToken.user_id == user_id,
            RefreshToken.revoked == False
        )
    )
    tokens = result.scalars().all()
    
    now = datetime.now(timezone.utc)
    for token in tokens:
        token.revoked = True
        token.revoked_at = now
    
    await db.commit()
    logger.info(f"Revoked {len(tokens)} tokens for user {user_id}")
    return len(tokens)


async def cleanup_expired_tokens(db: AsyncSession) -> Tuple[int, int]:
    """
    Cleanup expired tokens from blacklist and refresh token table.
    Should be run periodically (e.g., daily via cron).
    Returns (blacklist_deleted, refresh_deleted)
    """
    now = datetime.now(timezone.utc)
    
    # Delete expired blacklisted tokens
    blacklist_result = await db.execute(
        delete(TokenBlacklist).where(TokenBlacklist.expires_at < now)
    )
    blacklist_deleted = blacklist_result.rowcount
    
    # Delete expired refresh tokens
    refresh_result = await db.execute(
        delete(RefreshToken).where(RefreshToken.expires_at < now)
    )
    refresh_deleted = refresh_result.rowcount
    
    await db.commit()
    logger.info(
        f"Token cleanup: {blacklist_deleted} blacklist entries, "
        f"{refresh_deleted} refresh tokens deleted"
    )
    return blacklist_deleted, refresh_deleted
