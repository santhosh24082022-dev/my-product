"""Usage: .venv/bin/python -m scripts.export_openapi   (no database needed)"""
from app.core.openapi import OPENAPI_PATH, export_openapi
from app.main import app

changed = export_openapi(app)
print(f"{'wrote' if changed else 'unchanged'}: {OPENAPI_PATH}")
