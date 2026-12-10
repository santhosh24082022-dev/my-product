import uuid
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, UploadFile

from app.core.config import settings

UPLOAD_ROOT = Path(__file__).resolve().parents[2] / settings.upload_dir
URL_PREFIX = "/uploads"


def _sniff(head: bytes) -> Optional[str]:
    """Trust the file's bytes, not the client's Content-Type or filename."""
    if head.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return ".webp"
    return None


async def save_image(file: UploadFile) -> str:
    """Validate (type + size) and store an image under a random name. Returns its public URL path."""
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"Image is too large (max {settings.max_upload_mb} MB).")
    ext = _sniff(data[:16])
    if not ext:
        raise HTTPException(415, "Only JPEG, PNG or WebP images are allowed.")
    UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"
    (UPLOAD_ROOT / name).write_bytes(data)
    return f"{URL_PREFIX}/{name}"


def delete_image_file(url: str) -> None:
    if url.startswith(f"{URL_PREFIX}/"):
        (UPLOAD_ROOT / Path(url).name).unlink(missing_ok=True)  # Path(...).name blocks path traversal
