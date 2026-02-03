"""
Container terminal WebSocket endpoint
Provides interactive terminal access to containers via WebSocket.
"""
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, HTTPException, status
import asyncio
import logging
from typing import Optional

from app.services.docker_service import docker_service
from app.services.token_service import decode_token, get_token_data

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/terminal", tags=["Terminal"])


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


@router.websocket("/containers/{container_id}")
async def container_terminal(
    websocket: WebSocket,
    container_id: str,
    token: str = Query(...)
):
    """
    WebSocket endpoint for interactive container terminal.
    
    Connect with: ws://host/api/terminal/containers/{container_id}?token={jwt_token}
    
    Messages:
    - Send text input to container stdin
    - Receive container stdout/stderr output
    - Send JSON control messages: {"type": "resize", "cols": 80, "rows": 24}
    """
    # Validate token
    user = await validate_websocket_token(token)
    if not user:
        await websocket.close(code=4001, reason="Invalid or expired token")
        return
    
    logger.info(f"Terminal connection from {user['username']} to container {container_id}")
    
    await websocket.accept()
    
    try:
        # Get container
        container = docker_service.client.containers.get(container_id)
        
        # Check container is running
        if container.status != "running":
            await websocket.send_json({
                "type": "error",
                "message": f"Container is not running (status: {container.status})"
            })
            await websocket.close(code=4002, reason="Container not running")
            return
        
        # Determine shell to use
        shell = "/bin/sh"  # Default shell
        # Try to detect if bash is available
        try:
            exec_check = container.exec_run("which bash", demux=False)
            if exec_check.exit_code == 0:
                shell = "/bin/bash"
        except Exception:
            pass
        
        # Create exec instance
        exec_instance = docker_service.client.api.exec_create(
            container.id,
            cmd=shell,
            stdin=True,
            tty=True,
            stdout=True,
            stderr=True
        )
        exec_id = exec_instance['Id']
        
        # Start exec with socket
        socket = docker_service.client.api.exec_start(
            exec_id,
            tty=True,
            socket=True,
            demux=False
        )
        
        # Get the raw socket
        sock = socket._sock
        sock.setblocking(False)
        
        await websocket.send_json({
            "type": "connected",
            "message": f"Connected to container {container_id}",
            "shell": shell
        })
        
        # Create tasks for bidirectional communication
        async def read_from_container():
            """Read output from container and send to WebSocket"""
            while True:
                try:
                    # Read from socket (non-blocking)
                    loop = asyncio.get_event_loop()
                    data = await loop.run_in_executor(None, lambda: sock.recv(4096))
                    
                    if not data:
                        break
                    
                    # Send to WebSocket
                    await websocket.send_text(data.decode('utf-8', errors='replace'))
                    
                except BlockingIOError:
                    await asyncio.sleep(0.01)
                except Exception as e:
                    logger.debug(f"Container read error: {e}")
                    break
        
        async def write_to_container():
            """Read from WebSocket and write to container"""
            while True:
                try:
                    message = await websocket.receive()
                    
                    if message["type"] == "websocket.disconnect":
                        break
                    
                    if "text" in message:
                        text = message["text"]
                        
                        # Check for control messages (JSON)
                        if text.startswith("{"):
                            try:
                                import json
                                control = json.loads(text)
                                
                                if control.get("type") == "resize":
                                    # Resize terminal
                                    cols = control.get("cols", 80)
                                    rows = control.get("rows", 24)
                                    docker_service.client.api.exec_resize(
                                        exec_id,
                                        height=rows,
                                        width=cols
                                    )
                                    continue
                                
                            except json.JSONDecodeError:
                                pass  # Not JSON, treat as regular input
                        
                        # Send input to container
                        sock.sendall(text.encode('utf-8'))
                    
                    elif "bytes" in message:
                        sock.sendall(message["bytes"])
                
                except WebSocketDisconnect:
                    break
                except Exception as e:
                    logger.debug(f"WebSocket read error: {e}")
                    break
        
        # Run both tasks concurrently
        read_task = asyncio.create_task(read_from_container())
        write_task = asyncio.create_task(write_to_container())
        
        try:
            await asyncio.gather(read_task, write_task, return_exceptions=True)
        except Exception as e:
            logger.debug(f"Terminal session error: {e}")
        finally:
            read_task.cancel()
            write_task.cancel()
            sock.close()
        
    except WebSocketDisconnect:
        logger.info(f"Terminal disconnected for container {container_id}")
    except Exception as e:
        logger.error(f"Terminal error for container {container_id}: {e}")
        try:
            await websocket.send_json({
                "type": "error",
                "message": str(e)
            })
        except Exception:
            pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass
        logger.info(f"Terminal session ended for container {container_id}")


@router.get("/containers/{container_id}/check")
async def check_terminal_support(container_id: str, token: str = Query(...)):
    """
    Check if a container supports terminal connections.
    Returns information about the container's terminal capabilities.
    """
    user = await validate_websocket_token(token)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token"
        )
    
    try:
        container = docker_service.client.containers.get(container_id)
        
        # Check if container is running
        is_running = container.status == "running"
        
        # Try to detect available shells
        shells = []
        if is_running:
            for shell in ["/bin/bash", "/bin/sh", "/bin/zsh", "/bin/ash"]:
                try:
                    result = container.exec_run(f"test -x {shell}", demux=False)
                    if result.exit_code == 0:
                        shells.append(shell)
                except Exception:
                    pass
        
        return {
            "container_id": container_id,
            "name": container.name,
            "status": container.status,
            "is_running": is_running,
            "terminal_supported": is_running and len(shells) > 0,
            "available_shells": shells,
            "recommended_shell": shells[0] if shells else None
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Container not found: {e}"
        )
