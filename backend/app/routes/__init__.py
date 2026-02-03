from app.routes.auth import router as auth_router
from app.routes.containers import router as containers_router
from app.routes.images import router as images_router
from app.routes.volumes import router as volumes_router
from app.routes.networks import router as networks_router
from app.routes.stacks import router as stacks_router
from app.routes.marketplace import router as marketplace_router
from app.routes.system import router as system_router
from app.routes.users import router as users_router
from app.routes.terminal import router as terminal_router
from app.routes.events import router as events_router

__all__ = [
    "auth_router",
    "containers_router",
    "images_router",
    "volumes_router",
    "networks_router",
    "stacks_router",
    "marketplace_router",
    "system_router",
    "users_router",
    "terminal_router",
    "events_router"
]
