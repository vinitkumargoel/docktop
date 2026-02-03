# Docktop

A modern, web-based Docker management platform inspired by Portainer. Manage your Docker containers, images, volumes, networks, and stacks with an intuitive UI.

## Features

- **Container Management**: Create, start, stop, restart, pause, and remove containers
- **Image Management**: Pull, push, build, and manage Docker images
- **Volume Management**: Create and manage persistent volumes
- **Network Management**: Create custom networks and manage container connectivity
- **Stack/Compose Support**: Deploy and manage Docker Compose stacks
- **Marketplace**: One-click deployment of popular applications
- **Real-time Monitoring**: Live container stats, logs, and events
- **Web Terminal**: Execute commands directly in containers
- **Dark/Light Theme**: Beautiful modern UI with theme support
- **JWT Authentication**: Secure access with role-based permissions

## Quick Start

### Production Deployment

```bash
# Build the image
docker build -t docktop:latest .

# Run the container
docker run -d \
  -p 9000:9000 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v docker_management_data:/app/data \
  --name docktop \
  --restart unless-stopped \
  docktop:latest
```

Access the UI at `http://localhost:9000`

**Default credentials:**
- Username: `admin`
- Password: `admin123`

### Development Setup

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd docktop
   ```

2. **Start with Docker Compose:**
   ```bash
   docker compose up
   ```

   Or run separately:

   **Backend:**
   ```bash
   cd backend
   python -m venv venv
   source venv/bin/activate  # or venv\Scripts\activate on Windows
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 9000
   ```

   **Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. Access:
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:9000/api`
   - API Docs: `http://localhost:9000/api/docs`

## Project Structure

```
docktop/
├── frontend/                 # React TypeScript frontend
│   ├── src/
│   │   ├── components/       # Reusable UI components
│   │   ├── pages/            # Route pages
│   │   ├── hooks/            # Custom React hooks
│   │   ├── services/         # API client
│   │   ├── stores/           # Zustand state stores
│   │   ├── types/            # TypeScript types
│   │   └── utils/            # Helper functions
│   └── package.json
├── backend/                  # Python FastAPI backend
│   ├── app/
│   │   ├── routes/           # API endpoints
│   │   ├── services/         # Business logic
│   │   ├── models/           # Database models
│   │   ├── schemas/          # Pydantic schemas
│   │   ├── middleware/       # Auth middleware
│   │   └── main.py           # FastAPI app
│   └── requirements.txt
├── marketplace/              # App templates
│   └── templates/
├── Dockerfile               # Production build
├── docker-compose.yml       # Development setup
└── README.md
```

## Technology Stack

### Frontend
- React 18 with TypeScript
- Tailwind CSS + shadcn/ui components
- Zustand for state management
- React Query for API caching
- React Router for navigation
- Recharts for data visualization
- xterm.js for terminal emulation
- Framer Motion for animations

### Backend
- Python 3.11+
- FastAPI for REST API
- SQLAlchemy (async) with SQLite
- Docker SDK for Python
- JWT authentication
- WebSocket for real-time features

## Configuration

Environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `SECRET_KEY` | JWT secret key | (required in production) |
| `ADMIN_USERNAME` | Initial admin username | `admin` |
| `ADMIN_PASSWORD` | Initial admin password | `admin123` |
| `ADMIN_EMAIL` | Admin email | `admin@localhost` |
| `DATABASE_URL` | Database connection | `sqlite+aiosqlite:///./data/app.db` |
| `PORT` | Server port | `9000` |
| `DEBUG` | Enable debug mode | `false` |

## API Documentation

The API documentation is automatically generated and available at:
- Swagger UI: `http://localhost:9000/api/docs`
- ReDoc: `http://localhost:9000/api/redoc`
- OpenAPI JSON: `http://localhost:9000/api/openapi.json`

## Marketplace Apps

Pre-configured templates for one-click deployment:

| Category | Apps |
|----------|------|
| Databases | PostgreSQL, MySQL, Redis |
| Development | Gitea |
| Monitoring | Uptime Kuma |
| Productivity | Nextcloud |
| Infrastructure | Nginx Proxy Manager, Portainer |

## Security Considerations

- Change default admin password immediately
- Use a strong `SECRET_KEY` in production
- Consider running behind a reverse proxy with HTTPS
- Limit Docker socket access (the container needs root access to Docker)

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT License - see LICENSE file for details
