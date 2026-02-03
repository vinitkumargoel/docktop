"""
Docktop - Configuration
"""
from pydantic_settings import BaseSettings
from pydantic import field_validator, model_validator
from functools import lru_cache
from typing import Self
import os
import re
import secrets
import logging

logger = logging.getLogger(__name__)

# Default secret key indicator - used to detect if secret wasn't changed
_DEFAULT_SECRET_KEY = "your-super-secret-key-change-in-production"


class Settings(BaseSettings):
    # Application
    app_name: str = "Docktop"
    app_version: str = "1.0.0"
    debug: bool = False
    environment: str = "development"  # development, staging, production
    
    # Server
    host: str = "0.0.0.0"
    port: int = 9000
    
    # Security
    secret_key: str = _DEFAULT_SECRET_KEY
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    min_password_length: int = 8
    require_password_complexity: bool = True
    
    # Database
    database_url: str = "sqlite+aiosqlite:///./data/app.db"
    
    # Docker
    docker_socket: str = "/var/run/docker.sock"
    
    # CORS
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:9000"]
    
    # Admin user (created on first run)
    admin_username: str = "admin"
    admin_password: str = "admin123"
    admin_email: str = "admin@localhost"
    
    # Registration settings
    allow_registration: bool = True  # Set to False to disable public registration
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
    
    @model_validator(mode='after')
    def validate_security_settings(self) -> Self:
        """Validate security-critical settings based on environment"""
        if self.environment == "production":
            # Check secret key in production
            if self.secret_key == _DEFAULT_SECRET_KEY:
                raise ValueError(
                    "CRITICAL: SECRET_KEY must be changed in production! "
                    "Set the SECRET_KEY environment variable to a secure random value."
                )
            if len(self.secret_key) < 32:
                raise ValueError(
                    "SECRET_KEY must be at least 32 characters in production"
                )
            
            # Check admin password in production
            if not self._is_strong_password(self.admin_password):
                raise ValueError(
                    "ADMIN_PASSWORD must be at least 12 characters and contain "
                    "uppercase, lowercase, numbers, and special characters in production"
                )
        elif self.environment in ("staging", "development"):
            # Warn about weak settings in non-production
            if self.secret_key == _DEFAULT_SECRET_KEY:
                logger.warning(
                    "Using default SECRET_KEY - this is acceptable for development only"
                )
            if self.admin_password == "admin123":
                logger.warning(
                    "Using weak default admin password - change before deploying"
                )
        
        return self
    
    def _is_strong_password(self, password: str) -> bool:
        """Check if password meets security requirements"""
        if len(password) < 12:
            return False
        if not re.search(r'[A-Z]', password):
            return False
        if not re.search(r'[a-z]', password):
            return False
        if not re.search(r'\d', password):
            return False
        if not re.search(r'[!@#$%^&*(),.?":{}|<>]', password):
            return False
        return True
    
    @classmethod
    def generate_secret_key(cls) -> str:
        """Generate a secure random secret key"""
        return secrets.token_urlsafe(64)


def validate_password_strength(password: str, settings: "Settings" = None) -> tuple[bool, str]:
    """
    Validate password strength against configured requirements.
    Returns (is_valid, error_message)
    """
    if settings is None:
        settings = get_settings()
    
    if len(password) < settings.min_password_length:
        return False, f"Password must be at least {settings.min_password_length} characters"
    
    if settings.require_password_complexity:
        if not re.search(r'[A-Z]', password):
            return False, "Password must contain at least one uppercase letter"
        if not re.search(r'[a-z]', password):
            return False, "Password must contain at least one lowercase letter"
        if not re.search(r'\d', password):
            return False, "Password must contain at least one number"
    
    return True, ""


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
