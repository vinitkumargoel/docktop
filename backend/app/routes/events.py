"""
Docker events WebSocket endpoint
Provides real-time Docker event streaming via WebSocket.
"""
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
import asyncio
import json
import logging
from datetime import datetime
from typing import Optional, Set

from app.services.docker_service import docker_service
from app.services.token_service import decode_token, get_token_data

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/events", tags=["Events"])

# Keep track of active WebSocket connections for broadcasting
active_connections: Set[WebSocket] = set()


async def validate_websocket_token(token: str) -> Optional[dict]:
    """Validate JWT token for WebSocket connections"""
    if not token:
        return None
    
    payload = decode_token(token)
    if not payload:
        return None
    
    token_data = get_token_data(payload)
    if not token_data:
        return None
    
    return {
        "user_id": token_data.user_id,
        "username": token_data.username,
        "role": token_data.role
    }


def format_docker_event(event: dict) -> dict:
    """Format a Docker event for the client"""
    return {
        "type": event.get("Type", "unknown"),
        "action": event.get("Action", "unknown"),
        "actor": {
            "id": event.get("Actor", {}).get("ID", ""),
            "attributes": event.get("Actor", {}).get("Attributes", {})
        },
        "time": event.get("time", 0),
        "timeNano": event.get("timeNano", 0),
        "timestamp": datetime.fromtimestamp(event.get("time", 0)).isoformat() if event.get("time") else None
    }


@router.websocket("")
async def docker_events_stream(
    websocket: WebSocket,
    token: str = Query(...),
    types: Optional[str] = Query(None, description="Comma-separated event types to filter (container,image,network,volume)")
):
    """
    WebSocket endpoint for streaming Docker events in real-time.
    
    Connect with: ws://host/api/events?token={jwt_token}
    
    Optional query parameters:
    - types: Comma-separated list of event types to filter (container,image,network,volume,plugin,daemon)
    
    Events are sent as JSON:
    {
        "type": "container",
        "action": "start",
        "actor": {
            "id": "abc123...",
            "attributes": {"name": "my-container", ...}
        },
        "time": 1234567890,
        "timestamp": "2024-01-15T10:30:00"
    }
    """
    # Validate token
    user = await validate_websocket_token(token)
    if not user:
        await websocket.close(code=4001, reason="Invalid or expired token")
        return
    
    logger.info(f"Events stream connected: {user['username']}")
    
    await websocket.accept()
    active_connections.add(websocket)
    
    try:
        # Parse type filters
        type_filters = None
        if types:
            type_filters = [t.strip() for t in types.split(",") if t.strip()]
        
        # Build filters for Docker events API
        filters = {}
        if type_filters:
            filters["type"] = type_filters
        
        await websocket.send_json({
            "type": "connected",
            "message": "Connected to Docker events stream",
            "filters": type_filters or ["all"]
        })
        
        # Stream Docker events
        async def stream_events():
            """Generator that yields Docker events"""
            try:
                # The Docker SDK events() is a blocking generator
                # We run it in a thread pool to not block the event loop
                loop = asyncio.get_event_loop()
                
                for event in docker_service.client.events(decode=True, filters=filters):
                    try:
                        formatted_event = format_docker_event(event)
                        yield formatted_event
                    except Exception as e:
                        logger.warning(f"Error formatting event: {e}")
                        continue
                        
            except Exception as e:
                logger.error(f"Error in event stream: {e}")
                raise
        
        # Create task to check for client disconnect
        async def check_disconnect():
            """Monitor for client disconnect"""
            try:
                while True:
                    message = await websocket.receive()
                    if message["type"] == "websocket.disconnect":
                        return True
                    # Handle ping/pong or other client messages
                    if "text" in message:
                        try:
                            data = json.loads(message["text"])
                            if data.get("type") == "ping":
                                await websocket.send_json({"type": "pong"})
                        except json.JSONDecodeError:
                            pass
            except WebSocketDisconnect:
                return True
            except Exception:
                return True
        
        # Run event streaming
        disconnect_task = asyncio.create_task(check_disconnect())
        
        try:
            # Use run_in_executor for the blocking Docker events iterator
            loop = asyncio.get_event_loop()
            events_iterator = docker_service.client.events(decode=True, filters=filters)
            
            while True:
                # Check if client disconnected
                if disconnect_task.done():
                    break
                
                try:
                    # Read event with timeout to allow checking disconnect
                    event = await asyncio.wait_for(
                        loop.run_in_executor(None, lambda: next(events_iterator, None)),
                        timeout=1.0
                    )
                    
                    if event is None:
                        continue
                    
                    # Format and send event
                    formatted_event = format_docker_event(event)
                    await websocket.send_json(formatted_event)
                    
                except asyncio.TimeoutError:
                    # No event received, continue loop to check disconnect
                    continue
                except StopIteration:
                    break
                except Exception as e:
                    logger.debug(f"Event processing error: {e}")
                    continue
                    
        finally:
            disconnect_task.cancel()
            events_iterator.close()
        
    except WebSocketDisconnect:
        logger.info(f"Events stream disconnected: {user['username']}")
    except Exception as e:
        logger.error(f"Events stream error: {e}")
        try:
            await websocket.send_json({
                "type": "error",
                "message": str(e)
            })
        except Exception:
            pass
    finally:
        active_connections.discard(websocket)
        try:
            await websocket.close()
        except Exception:
            pass
        logger.info(f"Events stream closed for: {user['username']}")


@router.get("/recent")
async def get_recent_events(
    token: str = Query(...),
    limit: int = Query(50, ge=1, le=200),
    types: Optional[str] = Query(None, description="Comma-separated event types")
):
    """
    Get recent Docker events (not real-time).
    
    Note: This endpoint fetches recent events from Docker's event log.
    For real-time events, use the WebSocket endpoint.
    """
    user = await validate_websocket_token(token)
    if not user:
        from fastapi import HTTPException, status
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token"
        )
    
    # Parse type filters
    filters = {}
    if types:
        type_filters = [t.strip() for t in types.split(",") if t.strip()]
        if type_filters:
            filters["type"] = type_filters
    
    # Collect recent events
    # Note: Docker events API doesn't have a "recent" option,
    # so we use since with a short duration
    from datetime import datetime, timedelta
    since = datetime.utcnow() - timedelta(minutes=5)
    until = datetime.utcnow()
    
    events = []
    try:
        for event in docker_service.client.events(
            decode=True, 
            filters=filters,
            since=since,
            until=until
        ):
            events.append(format_docker_event(event))
            if len(events) >= limit:
                break
    except Exception as e:
        logger.error(f"Error fetching recent events: {e}")
    
    return {
        "events": events,
        "count": len(events),
        "since": since.isoformat(),
        "until": until.isoformat()
    }
