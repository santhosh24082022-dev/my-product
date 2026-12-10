from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Role
from app.models.user import ROLE_ADMIN, ROLE_USER


def seed_roles(db: Session) -> None:
    existing = set(db.scalars(select(Role.name)).all())
    for name in (ROLE_ADMIN, ROLE_USER):
        if name not in existing:
            db.add(Role(name=name))
    db.commit()
