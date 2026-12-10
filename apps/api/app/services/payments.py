"""Stripe Checkout. Optional: with no STRIPE_SECRET_KEY only cash on delivery is offered."""
from typing import Optional

import stripe
from fastapi import HTTPException

from app.core.config import settings
from app.models import Order


def stripe_enabled() -> bool:
    return bool(settings.stripe_secret_key)


def _client() -> None:
    if not stripe_enabled():
        raise HTTPException(503, "Card payments aren't configured on this server.")
    stripe.api_key = settings.stripe_secret_key


def create_checkout_session(order: Order) -> stripe.checkout.Session:
    """One Checkout Session per order; amounts are the snapshot stored on the order (never re-read from products)."""
    _client()
    cur = order.currency.lower()
    lines = [
        {
            "quantity": it.quantity,
            "price_data": {"currency": cur, "unit_amount": it.unit_price, "product_data": {"name": it.name}},
        }
        for it in order.items
    ]
    if order.shipping:
        lines.append(
            {"quantity": 1, "price_data": {"currency": cur, "unit_amount": order.shipping, "product_data": {"name": "Shipping"}}}
        )
    kwargs = {}
    if order.discount:
        coupon = stripe.Coupon.create(amount_off=order.discount, currency=cur, duration="once", name=order.coupon_code or "Discount")
        kwargs["discounts"] = [{"coupon": coupon.id}]
    base = settings.web_url.rstrip("/")
    try:
        return stripe.checkout.Session.create(
            mode="payment",
            line_items=lines,
            client_reference_id=str(order.id),
            metadata={"order_id": str(order.id)},
            success_url=f"{base}/orders/{order.id}?paid=1",
            cancel_url=f"{base}/orders/{order.id}",
            idempotency_key=f"order-{order.id}-session",
            **kwargs,
        )
    except stripe.error.StripeError as exc:
        raise HTTPException(502, "We couldn't start the card payment. Please try again or choose cash on delivery.") from exc


def retrieve_session(session_id: str) -> Optional[stripe.checkout.Session]:
    _client()
    try:
        return stripe.checkout.Session.retrieve(session_id)
    except stripe.error.StripeError:
        return None


def expire_session(session_id: str) -> None:
    """Best effort: stops the customer paying for an order we've cancelled."""
    try:
        _client()
        stripe.checkout.Session.expire(session_id)
    except Exception:  # noqa: BLE001 - already expired/paid/unreachable; nothing more to do
        pass


def parse_webhook(payload: bytes, signature: str):
    if not settings.stripe_webhook_secret:
        raise HTTPException(503, "Stripe webhooks aren't configured.")
    try:
        return stripe.Webhook.construct_event(payload, signature, settings.stripe_webhook_secret)
    except (ValueError, stripe.error.SignatureVerificationError):
        raise HTTPException(400, "Invalid webhook signature.")
