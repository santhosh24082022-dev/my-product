import uuid
import re
import unicodedata
from typing import Optional, Type

from sqlalchemy import select
from sqlalchemy.orm import Session


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "item"


def unique_slug(db: Session, model: Type, text: str, exclude_id: Optional[uuid.UUID] = None) -> str:
    """slug, slug-2, slug-3… whichever is free (ignoring the row being edited)."""
    base = slugify(text)
    slug, n = base, 1
    while True:
        found = db.scalar(select(model.id).where(model.slug == slug))
        if found is None or found == exclude_id:
            return slug
        n += 1
        slug = f"{base}-{n}"
