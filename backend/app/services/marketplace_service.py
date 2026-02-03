"""
Marketplace service - Manage app templates
"""
import os
import json
import yaml
from typing import List, Dict, Optional
from pathlib import Path
import logging
import re

from app.schemas.marketplace import MarketplaceApp, EnvVariable, PortConfig, VolumeConfig

logger = logging.getLogger(__name__)

# Base path for marketplace templates
# In Docker: /app/marketplace/templates (going 3 levels up from /app/app/services/)
TEMPLATES_PATH = Path(__file__).parent.parent.parent / "marketplace" / "templates"


class MarketplaceService:
    """Service for managing marketplace app templates"""
    
    def __init__(self):
        self._apps_cache: Dict[str, MarketplaceApp] = {}
        self._loaded = False
    
    def _ensure_loaded(self):
        """Load templates if not already loaded"""
        if not self._loaded:
            self._load_templates()
            self._loaded = True
    
    def _load_templates(self):
        """Load all marketplace templates from filesystem"""
        self._apps_cache = {}
        
        if not TEMPLATES_PATH.exists():
            logger.warning(f"Templates directory not found: {TEMPLATES_PATH}")
            return
        
        for app_dir in TEMPLATES_PATH.iterdir():
            if not app_dir.is_dir():
                continue
            
            try:
                app = self._load_template(app_dir)
                if app:
                    self._apps_cache[app.id] = app
            except Exception as e:
                logger.error(f"Failed to load template from {app_dir}: {e}")
    
    def _load_template(self, app_dir: Path) -> Optional[MarketplaceApp]:
        """Load a single app template"""
        metadata_file = app_dir / "metadata.json"
        compose_file = app_dir / "docker-compose.yml"
        
        if not metadata_file.exists() or not compose_file.exists():
            return None
        
        with open(metadata_file) as f:
            metadata = json.load(f)
        
        with open(compose_file) as f:
            compose_content = f.read()
        
        # Parse env variables
        env_variables = []
        for env in metadata.get('env_variables', []):
            env_variables.append(EnvVariable(
                name=env['name'],
                label=env.get('label', env['name']),
                description=env.get('description'),
                default=env.get('default'),
                required=env.get('required', False),
                type=env.get('type', 'text'),
                options=env.get('options', [])
            ))
        
        # Parse ports (support both naming conventions)
        ports = []
        for port in metadata.get('ports', []):
            # Support both 'container_port'/'host_port' and 'container'/'host' naming
            container_port = port.get('container_port') or port.get('container')
            host_port = port.get('host_port') or port.get('host') or container_port
            ports.append(PortConfig(
                container_port=container_port,
                host_port=host_port,
                protocol=port.get('protocol', 'tcp'),
                description=port.get('description')
            ))
        
        # Parse volumes
        volumes = []
        for vol in metadata.get('volumes', []):
            volumes.append(VolumeConfig(
                container_path=vol['container_path'],
                description=vol.get('description'),
                required=vol.get('required', False)
            ))
        
        # Load logo if exists
        logo_file = app_dir / "logo.svg"
        logo = None
        if logo_file.exists():
            with open(logo_file) as f:
                logo = f.read()
        
        return MarketplaceApp(
            id=metadata.get('id', app_dir.name),
            name=metadata['name'],
            description=metadata['description'],
            long_description=metadata.get('long_description'),
            category=metadata.get('category', 'misc'),
            logo=logo,
            website=metadata.get('website'),
            documentation=metadata.get('documentation'),
            version=metadata.get('version', 'latest'),
            popularity=metadata.get('popularity', 0),
            env_variables=env_variables,
            ports=ports,
            volumes=volumes,
            default_credentials=metadata.get('default_credentials'),
            compose_template=compose_content
        )
    
    def list_apps(self, category: Optional[str] = None) -> List[MarketplaceApp]:
        """List all marketplace apps"""
        self._ensure_loaded()
        
        apps = list(self._apps_cache.values())
        
        if category:
            apps = [a for a in apps if a.category.lower() == category.lower()]
        
        # Sort by popularity
        apps.sort(key=lambda x: x.popularity, reverse=True)
        return apps
    
    def get_app(self, app_id: str) -> Optional[MarketplaceApp]:
        """Get a specific app by ID"""
        self._ensure_loaded()
        return self._apps_cache.get(app_id)
    
    def get_categories(self) -> List[str]:
        """Get all unique categories"""
        self._ensure_loaded()
        categories = set(app.category for app in self._apps_cache.values())
        return sorted(list(categories))
    
    def render_compose(
        self,
        app_id: str,
        env_values: Dict[str, str],
        port_mappings: Dict[str, int],
        volume_mappings: Dict[str, str]
    ) -> str:
        """Render compose template with user values"""
        app = self.get_app(app_id)
        if not app:
            raise ValueError(f"App not found: {app_id}")
        
        compose_content = app.compose_template
        
        # Replace environment variable placeholders
        for env in app.env_variables:
            value = env_values.get(env.name, env.default or '')
            placeholder = f"${{{env.name}}}"
            compose_content = compose_content.replace(placeholder, value)
        
        # Parse YAML to modify ports and volumes
        try:
            compose_data = yaml.safe_load(compose_content)
            
            # Update port mappings if provided
            if port_mappings and 'services' in compose_data:
                for service_name, service in compose_data['services'].items():
                    if 'ports' in service:
                        new_ports = []
                        for port in service['ports']:
                            if isinstance(port, str):
                                parts = port.split(':')
                                if len(parts) == 2:
                                    container_port = parts[1].split('/')[0]
                                    if container_port in port_mappings:
                                        host_port = port_mappings[container_port]
                                        new_ports.append(f"{host_port}:{parts[1]}")
                                    else:
                                        new_ports.append(port)
                                else:
                                    new_ports.append(port)
                            else:
                                new_ports.append(port)
                        service['ports'] = new_ports
            
            compose_content = yaml.dump(compose_data, default_flow_style=False)
        except yaml.YAMLError as e:
            logger.warning(f"Failed to parse compose YAML: {e}")
        
        return compose_content
    
    def reload_templates(self):
        """Force reload of all templates"""
        self._loaded = False
        self._ensure_loaded()


# Singleton instance
marketplace_service = MarketplaceService()
