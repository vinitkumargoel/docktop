"""
Authentication routes
"""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.user import UserCreate, UserResponse, Token, LoginRequest
from app.services.auth_service import (
    authenticate_user, create_user, get_user_by_username, get_user_by_email,
    get_user_by_id
)
from app.services import token_service
from app.middleware.auth import get_current_user
from app.middleware.rate_limit import limiter, AUTH_RATE_LIMIT
from app.models.user import User
from app.config import settings, validate_password_strength

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(AUTH_RATE_LIMIT)
async def register(
    request: Request,
    user_data: UserCreate,
    db: AsyncSession = Depends(get_db)
):
    """Register a new user"""
    # Check if registration is allowed
    if not settings.allow_registration:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Public registration is disabled"
        )
    
    # Validate password strength
    is_valid, error_msg = validate_password_strength(user_data.password)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=error_msg
        )
    
    # Check if username exists
    existing = await get_user_by_username(db, user_data.username)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    
    # Check if email exists
    existing = await get_user_by_email(db, user_data.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    # Create user
    user = await create_user(
        db,
        username=user_data.username,
        email=user_data.email,
        password=user_data.password
    )
    
    return user


@router.post("/login", response_model=Token)
@limiter.limit(AUTH_RATE_LIMIT)
async def login(
    request: Request,
    credentials: LoginRequest,
    db: AsyncSession = Depends(get_db)
):
    """Login and get access token"""
    user = await authenticate_user(db, credentials.username, credentials.password)
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
            headers={"WWW-Authenticate": "Bearer"}
        )
    
    # Check if account is locked
    if user.is_locked():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is temporarily locked due to too many failed login attempts"
        )
    
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled"
        )
    
    # Update last login time
    user.last_login = datetime.now(timezone.utc)
    user.failed_login_attempts = 0  # Reset failed attempts on successful login
    await db.commit()
    
    # Create tokens with proper tracking
    token_data = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role
    }
    
    access_token, access_jti, access_expires = token_service.create_access_token(token_data)
    refresh_token, refresh_jti, family_id, refresh_expires = token_service.create_refresh_token(token_data)
    
    # Store refresh token for rotation tracking
    await token_service.store_refresh_token(
        db,
        refresh_token,
        user.id,
        family_id,
        refresh_expires,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("User-Agent")
    )
    
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        must_change_password=user.must_change_password
    )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """Get current user info"""
    return current_user


@router.post("/refresh", response_model=Token)
@limiter.limit("10/minute")  # More lenient than login
async def refresh_token(
    request: Request,
    refresh_token: str,
    db: AsyncSession = Depends(get_db)
):
    """Refresh access token with token rotation"""
    # Decode and validate the refresh token
    payload = token_service.decode_token(refresh_token)
    
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token"
        )
    
    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type"
        )
    
    # Check if token is blacklisted
    jti = payload.get("jti")
    if jti and await token_service.is_token_blacklisted(db, jti):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has been revoked"
        )
    
    # Validate refresh token in database (rotation check)
    is_valid, old_refresh, error = await token_service.validate_refresh_token(db, refresh_token)
    
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=error or "Invalid refresh token"
        )
    
    # Get user
    user_id = int(payload.get("sub"))
    user = await get_user_by_id(db, user_id)
    
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive"
        )
    
    # Create new tokens (rotation)
    new_token_data = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role
    }
    
    new_access_token, _, _ = token_service.create_access_token(new_token_data)
    new_refresh_token, new_jti, _, new_expires = token_service.create_refresh_token(
        new_token_data,
        family_id=old_refresh.family_id  # Keep same family for theft detection
    )
    
    # Rotate refresh token
    await token_service.rotate_refresh_token(
        db,
        old_refresh,
        new_refresh_token,
        new_jti,
        new_expires,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("User-Agent")
    )
    
    return Token(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer"
    )


@router.post("/logout")
async def logout(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Logout - revokes the current access token and optionally all refresh tokens.
    """
    # Get the token from the authorization header
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
        payload = token_service.decode_token(token)
        
        if payload:
            jti = payload.get("jti")
            exp = payload.get("exp")
            if jti and exp:
                # Blacklist the access token
                from datetime import datetime
                expires_at = datetime.fromtimestamp(exp, tz=timezone.utc)
                await token_service.blacklist_token(
                    db, jti, "access", current_user.id, expires_at, reason="logout"
                )
    
    # Revoke all refresh tokens for this user (logout from all devices)
    await token_service.revoke_all_user_tokens(db, current_user.id)
    
    return {"message": "Successfully logged out from all devices"}


@router.post("/logout-current")
async def logout_current_session(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Logout current session only - revokes only the current access token.
    """
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
        payload = token_service.decode_token(token)
        
        if payload:
            jti = payload.get("jti")
            exp = payload.get("exp")
            if jti and exp:
                from datetime import datetime
                expires_at = datetime.fromtimestamp(exp, tz=timezone.utc)
                await token_service.blacklist_token(
                    db, jti, "access", current_user.id, expires_at, reason="logout_current"
                )
    
    return {"message": "Successfully logged out from current session"}


@router.post("/change-password")
@limiter.limit(AUTH_RATE_LIMIT)
async def change_password(
    request: Request,
    current_password: str,
    new_password: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Change user password"""
    from app.services.auth_service import verify_password, get_password_hash
    
    # Verify current password
    if not verify_password(current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect"
        )
    
    # Validate new password strength
    is_valid, error_msg = validate_password_strength(new_password)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=error_msg
        )
    
    # Update password
    current_user.hashed_password = get_password_hash(new_password)
    current_user.must_change_password = False  # Clear the flag
    await db.commit()
    
    # Revoke all existing tokens (force re-login)
    await token_service.revoke_all_user_tokens(db, current_user.id)
    
    return {"message": "Password changed successfully. Please log in again."}
