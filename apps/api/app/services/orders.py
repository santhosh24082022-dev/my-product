import uuid
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Address, Cart, Coupon, Order, OrderEvent, OrderItem, Payment, Product, User
from app.services import cart as cart_service
from app.services import payments


def add_event(order: Order, status: str, note: Optional[str] = None) -> None:
    order.events.append(OrderEvent(status=status, note=note))


def payment_of(order: Order, db: Session) -> Optional[Payment]:
    return db.scalar(select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc(), Payment.id.desc()))


def place_order(db: Session, user: User, address_id: uuid.UUID, method: str, coupon_code: Optional[str], key: Optional[str]):
    """Creates the order, reserves stock and empties the cart in one transaction. -> (order, created)"""
    if key:
        existing = db.scalar(select(Order).where(Order.idempotency_key == f"{user.id}:{key}"))
        if existing:
            return existing, False  # a double-click / retry returns the same order
    if method == "stripe" and not payments.stripe_enabled():
        raise HTTPException(422, "Card payments aren't available. Choose cash on delivery.")

    address = db.get(Address, address_id)
    if not address or address.user_id != user.id:
        raise HTTPException(422, "Choose a delivery address.")
    cart = cart_service.get_cart(db, user)
    if not cart or not cart.items:
        raise HTTPException(422, "Your cart is empty.")
    for it in cart.items:
        issue = cart_service.line_issue(it.product, it.quantity)
        if issue:
            raise HTTPException(409, f"{it.product.name}: {issue}. Update your cart and try again.")

    subtotal = sum(cart_service.effective_price(i.product) * i.quantity for i in cart.items)
    discount, shipping, total, coupon = cart_service.quote(db, subtotal, coupon_code)

    order = Order(
        user_id=user.id,
        status="pending",
        subtotal=subtotal,
        discount=discount,
        shipping=shipping,
        total=total,
        currency=settings.currency,
        coupon_code=coupon.code if coupon else None,
        payment_method=method,
        idempotency_key=f"{user.id}:{key}" if key else None,
        address={
            "full_name": address.full_name, "phone": address.phone, "line1": address.line1, "line2": address.line2,
            "city": address.city, "state": address.state, "postal_code": address.postal_code, "country": address.country,
        },
    )
    for it in cart.items:
        p = it.product
        order.items.append(
            OrderItem(
                product_id=p.id, name=p.name, sku=p.sku, image_url=p.images[0].url if p.images else None,
                unit_price=cart_service.effective_price(p), quantity=it.quantity,
            )
        )
    add_event(order, "pending", "Order placed")
    db.add(order)

    # Reserve stock atomically: the WHERE guard makes overselling impossible even with concurrent buyers.
    for it in cart.items:
        res = db.execute(
            update(Product).where(Product.id == it.product_id, Product.stock >= it.quantity).values(stock=Product.stock - it.quantity)
        )
        if res.rowcount != 1:
            db.rollback()
            raise HTTPException(409, f"{it.product.name} just sold out. Update your cart and try again.")
    if method == "cod":  # card orders count as sold once paid
        for it in cart.items:
            db.execute(update(Product).where(Product.id == it.product_id).values(sold_count=Product.sold_count + it.quantity))
    if coupon:
        res = db.execute(
            update(Coupon)
            .where(Coupon.id == coupon.id, (Coupon.max_uses.is_(None)) | (Coupon.used_count < Coupon.max_uses))
            .values(used_count=Coupon.used_count + 1)
        )
        if res.rowcount != 1:
            db.rollback()
            raise HTTPException(422, "This coupon has been fully redeemed.")
    db.flush()
    db.add(Payment(order_id=order.id, provider=method, amount=total, currency=settings.currency, status="pending"))
    cart.items.clear()  # delete-orphan removes the rows and keeps the in-memory cart consistent
    db.commit()
    db.refresh(order)
    return order, True


def restock(db: Session, order: Order) -> None:
    """Undo what placing the order did. COD orders were counted as sold at placement; card orders only once paid."""
    for it in order.items:
        if it.product_id:
            values = {"stock": Product.stock + it.quantity}
            if order.payment_method == "cod":
                values["sold_count"] = Product.sold_count - it.quantity
            db.execute(update(Product).where(Product.id == it.product_id).values(**values))
    if order.coupon_code:
        db.execute(
            update(Coupon).where(Coupon.code == order.coupon_code, Coupon.used_count > 0).values(used_count=Coupon.used_count - 1)
        )


def cancel_order(db: Session, order: Order, note: str, allowed_from=("pending",)) -> None:
    if order.status not in allowed_from:
        raise HTTPException(409, "This order can no longer be cancelled.")
    restock(db, order)
    order.status = "cancelled"
    add_event(order, "cancelled", note)
    pay = payment_of(order, db)
    if pay and pay.status == "pending":
        pay.status = "failed"
        if pay.provider == "stripe" and pay.provider_ref:
            payments.expire_session(pay.provider_ref)
    db.commit()


def mark_paid(db: Session, order: Order, reference: Optional[str] = None) -> bool:
    """Idempotent: webhook and the return-page check can both call it. Returns True if it changed anything."""
    pay = payment_of(order, db)
    if order.status != "pending" or (pay and pay.status == "succeeded"):
        return False
    order.status = "paid"
    add_event(order, "paid", "Payment received")
    if pay:
        pay.status = "succeeded"
    for it in order.items:
        if it.product_id:
            db.execute(update(Product).where(Product.id == it.product_id).values(sold_count=Product.sold_count + it.quantity))
    db.commit()
    return True


# What an admin may do next. Paid card orders can't be cancelled here: refund in Stripe first (refunds aren't built).
CONFIRMED = ("paid", "processing", "shipped", "delivered")


def next_statuses(order: Order) -> list:
    cod = order.payment_method == "cod"
    table = {
        "pending": ["processing", "cancelled"] if cod else ["cancelled"],
        "paid": ["processing"],
        "processing": ["shipped"] + (["cancelled"] if cod else []),
        "shipped": ["delivered"],
    }
    return table.get(order.status, [])


def admin_set_status(db: Session, order: Order, status: str, note: Optional[str]) -> None:
    if status not in next_statuses(order):
        raise HTTPException(409, f"An order that is {order.status} can't move to {status}.")
    if status == "cancelled":
        cancel_order(db, order, note or "Cancelled by store", allowed_from=("pending", "processing"))
        return
    order.status = status
    add_event(order, status, note)
    if status == "delivered" and order.payment_method == "cod":
        pay = payment_of(order, db)
        if pay:
            pay.status = "succeeded"  # cash collected on delivery
    db.commit()
