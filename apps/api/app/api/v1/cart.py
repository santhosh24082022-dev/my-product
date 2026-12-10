import uuid
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models import CartItem, Product, User, WishlistItem
from app.schemas.shop import CartItemIn, CartOut, CartQuantityIn, WishlistOut
from app.services import cart as cart_service

router = APIRouter(tags=["cart"], dependencies=[Depends(get_current_user)])


def _product(db: Session, product_id: uuid.UUID) -> Product:
    p = db.get(Product, product_id)
    if not p or not p.is_active:
        raise HTTPException(404, "Product not found")
    return p


def _check_quantity(p: Product, quantity: int) -> None:
    if quantity > settings.max_cart_quantity:
        raise HTTPException(422, f"You can buy at most {settings.max_cart_quantity} of one item.")
    if p.stock <= 0:
        raise HTTPException(409, "This product is out of stock.")
    if quantity > p.stock:
        raise HTTPException(409, f"Only {p.stock} left in stock.")


def _fresh_cart(db: Session, user: User) -> CartOut:
    db.expire_all()
    return cart_service.cart_out(cart_service.get_cart(db, user))


@router.get("/cart", response_model=CartOut, summary="Current user's cart with live prices and stock")
def get_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return cart_service.cart_out(cart_service.get_cart(db, user))


@router.post("/cart/items", response_model=CartOut, summary="Add a product (adds to the existing quantity)")
def add_item(body: CartItemIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = _product(db, body.product_id)
    cart = cart_service.get_cart(db, user, create=True)
    item = next((i for i in cart.items if i.product_id == p.id), None)
    quantity = body.quantity + (item.quantity if item else 0)
    _check_quantity(p, quantity)
    if item:
        item.quantity = quantity
    else:
        db.add(CartItem(cart_id=cart.id, product_id=p.id, quantity=quantity))
    db.commit()
    return _fresh_cart(db, user)


@router.put("/cart/items/{product_id}", response_model=CartOut, summary="Set a line's quantity")
def set_quantity(product_id: uuid.UUID, body: CartQuantityIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = cart_service.get_cart(db, user)
    item = next((i for i in (cart.items if cart else []) if i.product_id == product_id), None)
    if not item:
        raise HTTPException(404, "That item isn't in your cart")
    _check_quantity(item.product, body.quantity)
    item.quantity = body.quantity
    db.commit()
    return _fresh_cart(db, user)


@router.delete("/cart/items/{product_id}", response_model=CartOut, summary="Remove a line")
def remove_item(product_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = cart_service.get_cart(db, user)
    for item in list(cart.items if cart else []):
        if item.product_id == product_id:
            db.delete(item)
    db.commit()
    return _fresh_cart(db, user)


@router.delete("/cart", response_model=CartOut, summary="Empty the cart")
def clear_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = cart_service.get_cart(db, user)
    for item in list(cart.items if cart else []):
        db.delete(item)
    db.commit()
    return _fresh_cart(db, user)


# ---- wishlist --------------------------------------------------------------------------------------
def _wishlist(db: Session, user: User) -> WishlistOut:
    products = db.scalars(
        select(Product)
        .join(WishlistItem, WishlistItem.product_id == Product.id)
        .where(WishlistItem.user_id == user.id, Product.is_active.is_(True))
        .order_by(WishlistItem.created_at.desc(), WishlistItem.id.desc())
        .options(selectinload(Product.images), selectinload(Product.category))
    ).all()
    return WishlistOut(items=products, product_ids=[p.id for p in products])


@router.get("/wishlist", response_model=WishlistOut, summary="Saved products")
def get_wishlist(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _wishlist(db, user)


@router.put("/wishlist/{product_id}", response_model=WishlistOut, summary="Save a product (idempotent)")
def add_wishlist(product_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _product(db, product_id)
    if not db.scalar(select(WishlistItem).where(WishlistItem.user_id == user.id, WishlistItem.product_id == product_id)):
        db.add(WishlistItem(user_id=user.id, product_id=product_id))
        db.commit()
    return _wishlist(db, user)


@router.delete("/wishlist/{product_id}", response_model=WishlistOut, summary="Remove a saved product")
def remove_wishlist(product_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    for w in db.scalars(select(WishlistItem).where(WishlistItem.user_id == user.id, WishlistItem.product_id == product_id)):
        db.delete(w)
    db.commit()
    return _wishlist(db, user)
