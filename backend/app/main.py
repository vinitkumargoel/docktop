"""
Docktop - Main Application
"""
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.config import settings
from app.database import init_db, async_session
from app.services.auth_service import create_admin_user
from app.routes import (
    auth_router,
    containers_router,
    images_router,
    volumes_router,
    networks_router,
    stacks_router,
    marketplace_router,
    system_router
)

# Configure logging
logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan events"""
    # Startup
    logger.info("Starting Docktop...")
    
    # Initialize database
    await init_db()
    logger.info("Database initialized")
    
    # Create admin user
    async with async_session() as session:
        await create_admin_user(session)
        await session.commit()
    logger.info("Admin user checked/created")
    
    # Test Docker connection
    from app.services.docker_service import docker_service
    if docker_service.ping():
        logger.info("Docker connection successful")
    else:
        logger.warning("Docker connection failed - some features will be unavailable")
    
    yield
    
    # Shutdown
    logger.info("Shutting down Docktop...")


# Create FastAPI application
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="A modern Docker management platform",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routers
app.include_router(auth_router)
app.include_router(containers_router)
app.include_router(images_router)
app.include_router(volumes_router)
app.include_router(networks_router)
app.include_router(stacks_router)
app.include_router(marketplace_router)
app.include_router(system_router)

# Serve static files (frontend)
# In Docker container: /app/app/main.py -> /app/frontend/dist (go up 1 level, then frontend/dist)
frontend_path = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.exists(frontend_path):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_path, "assets")), name="assets")
    
    @app.get("/")
    async def serve_frontend():
        return FileResponse(os.path.join(frontend_path, "index.html"))
    
    @app.get("/{full_path:path}")
    async def catch_all(full_path: str):
        # Serve static files or fall back to index.html for SPA routing
        file_path = os.path.join(frontend_path, full_path)
        if os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(frontend_path, "index.html"))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.debug
    )
