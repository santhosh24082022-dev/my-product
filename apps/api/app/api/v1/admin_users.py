import math
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.db.session import get_db
from app.models import Order, RefreshToken, Role, User
from app.schemas.admin import AdminUserOut, AdminUserPage, UserActiveIn
from app.services.orders import CONFIRMED

router = APIRouter(prefix="/admin/users", tags=["admin-users"], dependencies=[Depends(require_admin)])


def _out(db: Session, users) -> list:
    ids = [u.id for u in users]
    stats = {}
    if ids:
        rows = db.execute(
            select(
                Order.user_id,
                func.count(Order.id),
                func.coalesce(func.sum(Order.total).filter(Order.status.in_(CONFIRMED)), 0),
            ).where(Order.user_id.in_(ids)).group_by(Order.user_id)
        )
        stats = {uid: (n, spent) for uid, n, spent in rows}
    return [
        AdminUserOut(
            id=u.id, full_name=u.full_name, phone=u.phone, email=u.email, role_name=u.role_name, is_active=u.is_active,
            created_at=u.created_at, order_count=stats.get(u.id, (0, 0))[0], total_spent=int(stats.get(u.id, (0, 0))[1]),
        )
        for u in users
    ]


@router.get("", response_model=AdminUserPage, summary="Users with their order totals")
def list_users(
    q: Optional[str] = Query(default=None, max_length=100),
    role: Optional[str] = Query(default=None, pattern="^(admin|user)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(User)
    if role:
        stmt = stmt.join(Role, Role.id == User.role_id).where(Role.name == role)
    if q:
        t = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(t), User.phone.ilike(t), User.email.ilike(t)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(User.created_at.desc(), User.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return AdminUserPage(items=_out(db, rows), total=total, page=page, page_size=page_size, pages=math.ceil(total / page_size))


@router.put("/{user_id}/active", response_model=AdminUserOut, summary="Deactivate or reactivate an account")
def set_active(user_id: uuid.UUID, body: UserActiveIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == admin.id and not body.is_active:
        raise HTTPException(409, "You can't deactivate your own account.")
    user.is_active = body.is_active
    if not body.is_active:  # end their sessions now rather than when the access token lapses
        for t in db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))):
            t.revoked_at = func.now()
    db.commit()
    return _out(db, [user])[0]
