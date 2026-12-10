import uuid
import math
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from datetime import datetime, timezone
from typing import List

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models import Coupon, Order, OrderItem, Payment, User
from app.schemas.shop import (
    CheckoutConfigOut, CouponOfferOut, OrderOut, OrderPage, OrderSummary, PlaceOrderIn, PlacedOrderOut, QuoteIn, QuoteOut,
)
from app.services import cart as cart_service
from app.services import orders as order_service
from app.services import payments

router = APIRouter(tags=["orders"])


def order_out(db: Session, order: Order) -> OrderOut:
    out = OrderOut.model_validate(order)
    pay = order_service.payment_of(order, db)
    out.payment_status = pay.status if pay else "pending"
    return out


def _own(db: Session, user: User, order_id: uuid.UUID) -> Order:
    o = db.scalar(
        select(Order).where(Order.id == order_id, Order.user_id == user.id).options(selectinload(Order.items), selectinload(Order.events))
    )
    if not o:
        raise HTTPException(404, "Order not found")
    return o


@router.get("/checkout/config", response_model=CheckoutConfigOut, summary="Public checkout options")
def checkout_config():
    return CheckoutConfigOut(
        currency=settings.currency,
        stripe_enabled=payments.stripe_enabled(),
        shipping_flat=settings.shipping_flat,
        free_shipping_above=settings.free_shipping_above,
    )


@router.get("/checkout/coupons", response_model=List[CouponOfferOut], summary="Coupons the customer can use right now")
def available_coupons(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    return db.scalars(
        select(Coupon)
        .where(
            Coupon.is_active.is_(True),
            or_(Coupon.expires_at.is_(None), Coupon.expires_at > now),
            or_(Coupon.max_uses.is_(None), Coupon.used_count < Coupon.max_uses),
        )
        .order_by(Coupon.created_at.desc(), Coupon.id.desc())
    ).all()


@router.post("/checkout/quote", response_model=QuoteOut, summary="Price the cart with an optional coupon")
def quote(body: QuoteIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = cart_service.get_cart(db, user)
    subtotal = cart_service.cart_out(cart).subtotal
    discount, shipping, total, coupon = cart_service.quote(db, subtotal, body.coupon_code)
    return QuoteOut(subtotal=subtotal, discount=discount, shipping=shipping, total=total, coupon_code=coupon.code if coupon else None)


@router.post("/orders", response_model=PlacedOrderOut, status_code=201, summary="Place an order from the cart")
def place_order(
    body: PlaceOrderIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    idempotency_key: Optional[str] = Header(default=None, max_length=60, description="Send the same key on retries to avoid duplicate orders"),
):
    order, created = order_service.place_order(db, user, body.address_id, body.payment_method, body.coupon_code, idempotency_key)
    url = None
    if order.payment_method == "stripe" and order.status == "pending":
        pay = order_service.payment_of(order, db)
        if created:
            try:
                session = payments.create_checkout_session(order)
            except HTTPException:
                order_service.cancel_order(db, order, "Payment could not be started")
                raise
            pay.provider_ref = session.id
            db.commit()
            url = session.url
        else:
            session = payments.retrieve_session(pay.provider_ref) if pay and pay.provider_ref else None
            url = session.url if session else None
    return PlacedOrderOut(order=order_out(db, order), payment_url=url)


@router.get("/orders", response_model=OrderPage, summary="My orders, newest first")
def list_orders(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    total = db.scalar(select(func.count()).select_from(Order).where(Order.user_id == user.id)) or 0
    rows = db.scalars(
        select(Order).where(Order.user_id == user.id).order_by(Order.created_at.desc(), Order.id.desc())
        .options(selectinload(Order.items)).offset((page - 1) * page_size).limit(page_size)
    ).all()
    items = [
        OrderSummary(
            id=o.id, status=o.status, total=o.total, currency=o.currency, payment_method=o.payment_method,
            item_count=sum(i.quantity for i in o.items), created_at=o.created_at,
            preview_image=next((i.image_url for i in o.items if i.image_url), None),
        )
        for o in rows
    ]
    return OrderPage(items=items, total=total, page=page, page_size=page_size, pages=math.ceil(total / page_size))


@router.get("/orders/{order_id}", response_model=OrderOut, summary="One of my orders")
def get_order(order_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return order_out(db, _own(db, user, order_id))


@router.post("/orders/{order_id}/cancel", response_model=OrderOut, summary="Cancel an order that hasn't been processed yet")
def cancel(order_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    order = _own(db, user, order_id)
    order_service.cancel_order(db, order, "Cancelled by customer")
    return order_out(db, order)


@router.post("/orders/{order_id}/sync-payment", response_model=OrderOut, summary="Re-check a card payment with Stripe")
def sync_payment(order_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Safety net for when the webhook is slow or unreachable (e.g. local development)."""
    order = _own(db, user, order_id)
    pay = order_service.payment_of(order, db)
    if order.status == "pending" and pay and pay.provider == "stripe" and pay.provider_ref:
        session = payments.retrieve_session(pay.provider_ref)
        if session and session.payment_status == "paid":
            order_service.mark_paid(db, order)
    return order_out(db, order)


@router.post("/payments/stripe/webhook", include_in_schema=False)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    event = payments.parse_webhook(await request.body(), request.headers.get("stripe-signature", ""))
    obj = event["data"]["object"]
    if event["type"] in ("checkout.session.completed", "checkout.session.expired"):
        pay = db.scalar(select(Payment).where(Payment.provider_ref == obj["id"]))
        order = db.get(Order, pay.order_id) if pay else None
        if order:
            if event["type"] == "checkout.session.completed" and obj.get("payment_status") == "paid":
                order_service.mark_paid(db, order)
            elif event["type"] == "checkout.session.expired" and order.status == "pending":
                order_service.cancel_order(db, order, "Payment window expired")
    return {"received": True}
