"""
User management routes (Admin only)
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional
import logging

from app.database import get_db
from app.middleware.auth import get_current_user, get_admin_user
from app.models.user import User, UserRole
from app.schemas.user import UserCreate, UserResponse, UserUpdate
from app.services.auth_service import (
    get_user_by_username, get_user_by_email, get_user_by_id,
    create_user, update_user, get_password_hash
)
from app.services import token_service
from app.config import validate_password_strength

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/users", tags=["User Management"])


class UserListResponse:
    """Response model for user list"""
    def __init__(self, users: list, total: int, page: int = 1, per_page: int = 20, pages: int = 1):
        self.users = users
        self.total = total
        self.page = page
        self.per_page = per_page
        self.pages = pages


@router.get("")
async def list_users(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None, description="Search by username or email"),
    role: Optional[str] = Query(None, description="Filter by role"),
    is_active: Optional[bool] = Query(None, description="Filter by active status"),
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """List all users (Admin only)"""
    query = select(User)
    
    # Apply filters
    if search:
        query = query.where(
            (User.username.ilike(f"%{search}%")) | 
            (User.email.ilike(f"%{search}%"))
        )
    if role:
        query = query.where(User.role == role)
    if is_active is not None:
        query = query.where(User.is_active == is_active)
    
    # Count total
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0
    
    # Apply pagination
    query = query.order_by(User.created_at.desc())
    query = query.offset((page - 1) * per_page).limit(per_page)
    
    result = await db.execute(query)
    users = result.scalars().all()
    
    # Convert to response format
    user_responses = [
        {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "role": user.role,
            "is_active": user.is_active,
            "must_change_password": user.must_change_password,
            "last_login": user.last_login.isoformat() if user.last_login else None,
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "updated_at": user.updated_at.isoformat() if user.updated_at else None,
        }
        for user in users
    ]
    
    return {
        "users": user_responses,
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": (total + per_page - 1) // per_page if total > 0 else 1
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_new_user(
    user_data: UserCreate,
    role: str = Query("user", description="User role"),
    must_change_password: bool = Query(False, description="Require password change on first login"),
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new user (Admin only)"""
    # Validate role
    valid_roles = [r.value for r in UserRole]
    if role not in valid_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role. Must be one of: {', '.join(valid_roles)}"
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
        password=user_data.password,
        role=role
    )
    
    # Set must_change_password flag
    if must_change_password:
        user.must_change_password = True
        await db.commit()
        await db.refresh(user)
    
    logger.info(f"Admin {current_user.username} created user {user.username} with role {role}")
    
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "must_change_password": user.must_change_password,
        "created_at": user.created_at.isoformat() if user.created_at else None
    }


@router.get("/{user_id}")
async def get_user(
    user_id: int,
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Get user details (Admin only)"""
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "must_change_password": user.must_change_password,
        "failed_login_attempts": user.failed_login_attempts,
        "locked_until": user.locked_until.isoformat() if user.locked_until else None,
        "last_login": user.last_login.isoformat() if user.last_login else None,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "updated_at": user.updated_at.isoformat() if user.updated_at else None
    }


@router.put("/{user_id}")
async def update_user_details(
    user_id: int,
    user_data: UserUpdate,
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Update user details (Admin only)"""
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Prevent modifying last admin
    if user.role == UserRole.ADMIN.value and user_data.role and user_data.role != UserRole.ADMIN.value:
        # Check if this is the last admin
        count_result = await db.execute(
            select(func.count()).where(User.role == UserRole.ADMIN.value)
        )
        admin_count = count_result.scalar()
        if admin_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove admin role from the last admin user"
            )
    
    # Validate new password if provided
    if user_data.password:
        is_valid, error_msg = validate_password_strength(user_data.password)
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_msg
            )
    
    # Check username uniqueness if changing
    if user_data.username and user_data.username != user.username:
        existing = await get_user_by_username(db, user_data.username)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already taken"
            )
    
    # Check email uniqueness if changing
    if user_data.email and user_data.email != user.email:
        existing = await get_user_by_email(db, user_data.email)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already taken"
            )
    
    # Update user
    updated_user = await update_user(
        db, user,
        username=user_data.username,
        email=user_data.email,
        password=user_data.password,
        role=user_data.role,
        is_active=user_data.is_active
    )
    
    # If password changed, revoke all tokens
    if user_data.password:
        await token_service.revoke_all_user_tokens(db, user.id)
        logger.info(f"Admin {current_user.username} changed password for user {user.username}")
    
    logger.info(f"Admin {current_user.username} updated user {user.username}")
    
    return {
        "id": updated_user.id,
        "username": updated_user.username,
        "email": updated_user.email,
        "role": updated_user.role,
        "is_active": updated_user.is_active,
        "updated_at": updated_user.updated_at.isoformat() if updated_user.updated_at else None
    }


@router.delete("/{user_id}")
async def delete_user(
    user_id: int,
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Delete a user (Admin only)"""
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Prevent self-deletion
    if user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own account"
        )
    
    # Prevent deleting last admin
    if user.role == UserRole.ADMIN.value:
        count_result = await db.execute(
            select(func.count()).where(User.role == UserRole.ADMIN.value)
        )
        admin_count = count_result.scalar()
        if admin_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete the last admin user"
            )
    
    username = user.username
    await db.delete(user)
    await db.commit()
    
    logger.info(f"Admin {current_user.username} deleted user {username}")
    
    return {"message": f"User '{username}' deleted successfully"}


@router.post("/{user_id}/unlock")
async def unlock_user(
    user_id: int,
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Unlock a locked user account (Admin only)"""
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    user.locked_until = None
    user.failed_login_attempts = 0
    await db.commit()
    
    logger.info(f"Admin {current_user.username} unlocked user {user.username}")
    
    return {"message": f"User '{user.username}' unlocked successfully"}


@router.post("/{user_id}/reset-password")
async def reset_user_password(
    user_id: int,
    new_password: str,
    must_change_password: bool = Query(True, description="Require password change on login"),
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Reset a user's password (Admin only)"""
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Validate new password
    is_valid, error_msg = validate_password_strength(new_password)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=error_msg
        )
    
    # Update password
    user.hashed_password = get_password_hash(new_password)
    user.must_change_password = must_change_password
    user.locked_until = None
    user.failed_login_attempts = 0
    await db.commit()
    
    # Revoke all tokens
    await token_service.revoke_all_user_tokens(db, user.id)
    
    logger.info(f"Admin {current_user.username} reset password for user {user.username}")
    
    return {"message": f"Password reset for user '{user.username}'"}


@router.post("/{user_id}/revoke-sessions")
async def revoke_user_sessions(
    user_id: int,
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Revoke all sessions/tokens for a user (Admin only)"""
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    count = await token_service.revoke_all_user_tokens(db, user.id)
    
    logger.info(f"Admin {current_user.username} revoked {count} tokens for user {user.username}")
    
    return {"message": f"Revoked {count} sessions for user '{user.username}'"}
