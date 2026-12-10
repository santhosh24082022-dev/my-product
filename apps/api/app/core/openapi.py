import json
from pathlib import Path

from fastapi import FastAPI
from fastapi.routing import APIRoute

OPENAPI_PATH = Path(__file__).resolve().parents[2] / "openapi.json"


def operation_id(route: APIRoute) -> str:
    """Stable, readable ids -> generated client names like `authLogin` / `useAuthLogin`."""
    return f"{route.tags[0]}_{route.name}" if route.tags else route.name


def export_openapi(app: FastAPI, path: Path = OPENAPI_PATH) -> bool:
    """Write the schema to disk; returns True only when the file changed (so watchers don't loop)."""
    text = json.dumps(app.openapi(), indent=2, sort_keys=True) + "\n"
    if path.exists() and path.read_text() == text:
        return False
    path.write_text(text)
    return True
