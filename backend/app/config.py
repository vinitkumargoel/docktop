"""
Docktop - Configuration
"""
from pydantic_settings import BaseSettings
from functools import lru_cache
import os


class Settings(BaseSettings):
    # Application
    app_name: str = "Docktop"
    app_version: str = "1.0.0"
    debug: bool = False
    
    # Server
    host: str = "0.0.0.0"
    port: int = 9000
    
    # Security
    secret_key: str = "your-super-secret-key-change-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    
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
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
