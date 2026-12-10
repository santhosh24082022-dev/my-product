from datetime import datetime, timezone

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


def utcnow() -> datetime:
    """Python-side default for `created_at`: microsecond precision, so rows sort newest-first even though ids are random UUIDs."""
    return datetime.now(timezone.utc)
