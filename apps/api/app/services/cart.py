from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.models import Cart, CartItem, Coupon, Product, User
from app.schemas.shop import CartLineOut, CartOut


def effective_price(p: Product) -> int:
    return p.discount_price if p.discount_price is not None else p.price


def get_cart(db: Session, user: User, create: bool = False) -> Optional[Cart]:
    cart = db.scalar(
        select(Cart)
        .where(Cart.user_id == user.id)
        .options(selectinload(Cart.items).selectinload(CartItem.product).selectinload(Product.images))
    )
    if cart is None and create:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.flush()
    return cart


def line_issue(product: Product, quantity: int) -> Optional[str]:
    if not product.is_active:
        return "No longer available"
    if product.stock <= 0:
        return "Out of stock"
    if quantity > product.stock:
        return f"Only {product.stock} left"
    return None


def cart_out(cart: Optional[Cart]) -> CartOut:
    lines: List[CartLineOut] = []
    for it in sorted(cart.items if cart else [], key=lambda i: i.id):
        p = it.product
        issue = line_issue(p, it.quantity)
        lines.append(
            CartLineOut(
                product_id=p.id,
                name=p.name,
                slug=p.slug,
                sku=p.sku,
                image_url=p.images[0].url if p.images else None,
                unit_price=effective_price(p),
                original_price=p.price,
                quantity=it.quantity,
                stock=p.stock,
                line_total=effective_price(p) * it.quantity,
                available=issue is None,
                issue=issue,
            )
        )
    return CartOut(
        items=lines,
        item_count=sum(l.quantity for l in lines),
        subtotal=sum(l.line_total for l in lines if l.available),
        has_issues=any(not l.available for l in lines),
    )


def shipping_for(subtotal: int) -> int:
    if subtotal <= 0:
        return 0
    if settings.free_shipping_above and subtotal >= settings.free_shipping_above:
        return 0
    return settings.shipping_flat


def find_coupon(db: Session, code: str, subtotal: int) -> Coupon:
    """Returns a usable coupon or raises 422 with a message the customer can act on."""
    coupon = db.scalar(select(Coupon).where(Coupon.code == code.strip().upper()))
    if not coupon or not coupon.is_active:
        raise HTTPException(422, "This coupon code isn't valid.")
    if coupon.expires_at:
        exp = coupon.expires_at if coupon.expires_at.tzinfo else coupon.expires_at.replace(tzinfo=timezone.utc)
        if exp < datetime.now(timezone.utc):
            raise HTTPException(422, "This coupon has expired.")
    if coupon.max_uses is not None and coupon.used_count >= coupon.max_uses:
        raise HTTPException(422, "This coupon has been fully redeemed.")
    if subtotal < coupon.min_order:
        raise HTTPException(422, f"This coupon needs a minimum order of {coupon.min_order / 100:.2f}.")
    return coupon


def coupon_discount(coupon: Coupon, subtotal: int) -> int:
    amount = subtotal * coupon.value // 100 if coupon.discount_type == "percent" else coupon.value
    return max(0, min(amount, subtotal))


def quote(db: Session, subtotal: int, coupon_code: Optional[str]) -> Tuple[int, int, int, Optional[Coupon]]:
    """-> (discount, shipping, total, coupon). Shipping is judged on the subtotal before discount."""
    coupon = find_coupon(db, coupon_code, subtotal) if coupon_code else None
    discount = coupon_discount(coupon, subtotal) if coupon else 0
    shipping = shipping_for(subtotal)
    return discount, shipping, subtotal - discount + shipping, coupon
