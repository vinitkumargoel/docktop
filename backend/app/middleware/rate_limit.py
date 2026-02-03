"""
Rate limiting middleware using slowapi
"""
from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from fastapi import Request, Response
from fastapi.responses import JSONResponse
import logging

logger = logging.getLogger(__name__)


def get_real_client_ip(request: Request) -> str:
    """
    Get real client IP, considering proxies.
    Checks X-Forwarded-For and X-Real-IP headers.
    """
    # Check X-Forwarded-For header (may contain multiple IPs)
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        # Get the first IP (original client)
        return forwarded_for.split(",")[0].strip()
    
    # Check X-Real-IP header
    real_ip = request.headers.get("X-Real-IP")
    if real_ip:
        return real_ip.strip()
    
    # Fallback to direct client IP
    return get_remote_address(request)


# Create limiter instance with custom key function
limiter = Limiter(
    key_func=get_real_client_ip,
    default_limits=["200/minute"],  # Default limit for all endpoints
    storage_uri="memory://",  # Use in-memory storage (use Redis in production)
    strategy="fixed-window"
)


async def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded) -> Response:
    """Custom handler for rate limit exceeded errors"""
    logger.warning(
        f"Rate limit exceeded for {get_real_client_ip(request)} "
        f"on {request.method} {request.url.path}"
    )
    return JSONResponse(
        status_code=429,
        content={
            "detail": "Too many requests",
            "retry_after": str(exc.detail).split("per")[0].strip() if exc.detail else "60",
            "error": "rate_limit_exceeded"
        },
        headers={"Retry-After": "60"}
    )


# Define rate limit decorators for different endpoint types
# These can be applied to route handlers

# Strict limits for authentication endpoints
AUTH_RATE_LIMIT = "5/minute"  # 5 login attempts per minute

# Standard limits for API endpoints  
API_RATE_LIMIT = "100/minute"

# Relaxed limits for read-only endpoints
READ_RATE_LIMIT = "200/minute"

# Very strict limits for sensitive operations
SENSITIVE_RATE_LIMIT = "10/hour"
