import uuid
import math
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import cast, func, or_, select, String
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_admin
from app.api.v1.orders import order_out
from app.db.session import get_db
from app.models import Order, Payment, User
from app.schemas.admin import AdminOrderOut, AdminOrderPage, AdminOrderSummary, CustomerRef, OrderStatus, OrderStatusIn
from app.services import orders as order_service

router = APIRouter(prefix="/admin/orders", tags=["admin-orders"], dependencies=[Depends(require_admin)])


def summary(db: Session, o: Order, users: dict, pay_status: dict) -> AdminOrderSummary:
    return AdminOrderSummary(
        id=o.id, status=o.status, total=o.total, currency=o.currency, payment_method=o.payment_method,
        payment_status=pay_status.get(o.id, "pending"), item_count=sum(i.quantity for i in o.items),
        created_at=o.created_at, customer=CustomerRef.model_validate(users[o.user_id]),
    )


def summaries(db: Session, orders) -> list:
    ids = [o.id for o in orders]
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({o.user_id for o in orders})))} if orders else {}
    pays = {p.order_id: p.status for p in db.scalars(select(Payment).where(Payment.order_id.in_(ids)).order_by(Payment.created_at))} if ids else {}
    return [summary(db, o, users, pays) for o in orders]


@router.get("", response_model=AdminOrderPage, summary="All orders, newest first")
def list_orders(
    status: Optional[OrderStatus] = None,
    q: Optional[str] = Query(default=None, max_length=100, description="Order number (start of the order id), customer name, phone or email"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(Order)
    if status:
        stmt = stmt.where(Order.status == status)
    if q:
        term = q.strip()
        conds = [User.full_name.ilike(f"%{term}%"), User.phone.ilike(f"%{term}%"), User.email.ilike(f"%{term}%")]
        ref = term.lstrip("#").replace("-", "").lower()
        if ref and all(c in "0123456789abcdef" for c in ref):  # order number = the start of the order id
            conds.append(func.replace(cast(Order.id, String), "-", "").ilike(f"{ref}%"))
        stmt = stmt.join(User, User.id == Order.user_id).where(or_(*conds))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(Order.created_at.desc(), Order.id.desc()).options(selectinload(Order.items)).offset((page - 1) * page_size).limit(page_size)).all()
    return AdminOrderPage(items=summaries(db, rows), total=total, page=page, page_size=page_size, pages=math.ceil(total / page_size))


def detail(db: Session, order: Order) -> AdminOrderOut:
    base = order_out(db, order)
    customer = CustomerRef.model_validate(db.get(User, order.user_id))
    return AdminOrderOut(**base.model_dump(), customer=customer, next_statuses=order_service.next_statuses(order))


def _get(db: Session, order_id: uuid.UUID) -> Order:
    o = db.scalar(select(Order).where(Order.id == order_id).options(selectinload(Order.items), selectinload(Order.events)))
    if not o:
        raise HTTPException(404, "Order not found")
    return o


@router.get("/{order_id}", response_model=AdminOrderOut, summary="One order with its customer")
def get_order(order_id: uuid.UUID, db: Session = Depends(get_db)):
    return detail(db, _get(db, order_id))


@router.put("/{order_id}/status", response_model=AdminOrderOut, summary="Move an order along its lifecycle")
def set_status(order_id: uuid.UUID, body: OrderStatusIn, db: Session = Depends(get_db)):
    order = _get(db, order_id)
    order_service.admin_set_status(db, order, body.status, body.note)
    return detail(db, order)
