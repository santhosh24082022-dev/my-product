import uuid
import math
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import Order, OrderItem, Product, Review, User
from app.schemas.reviews import MyReviewOut, ReviewIn, ReviewOut, ReviewPage

router = APIRouter(tags=["reviews"])


def author_name(user: User) -> str:
    parts = (user.full_name or "").split()
    if not parts:
        return "Customer"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0]}."


def review_out(r: Review) -> ReviewOut:
    return ReviewOut(id=r.id, rating=r.rating, title=r.title, comment=r.comment, author=author_name(r.user), created_at=r.created_at)


def has_received(db: Session, user: User, product_id: uuid.UUID) -> bool:
    return bool(
        db.scalar(
            select(OrderItem.id)
            .join(Order, Order.id == OrderItem.order_id)
            .where(Order.user_id == user.id, Order.status == "delivered", OrderItem.product_id == product_id)
            .limit(1)
        )
    )


def _active_product(db: Session, product_id: uuid.UUID) -> Product:
    p = db.get(Product, product_id)
    if not p or not p.is_active:
        raise HTTPException(404, "Product not found")
    return p


@router.get("/catalog/products/{slug}/reviews", response_model=ReviewPage, summary="Reviews and rating summary for a product")
def list_reviews(slug: str, page: int = Query(default=1, ge=1), page_size: int = Query(default=5, ge=1, le=50), db: Session = Depends(get_db)):
    product = db.scalar(select(Product).where(Product.slug == slug, Product.is_active.is_(True)))
    if not product:
        raise HTTPException(404, "Product not found")
    counts = {rating: n for rating, n in db.execute(select(Review.rating, func.count()).where(Review.product_id == product.id).group_by(Review.rating))}
    distribution = [counts.get(i, 0) for i in range(1, 6)]
    total = sum(distribution)
    average = round(sum((i + 1) * n for i, n in enumerate(distribution)) / total, 1) if total else 0.0
    rows = db.scalars(
        select(Review).where(Review.product_id == product.id).order_by(Review.created_at.desc(), Review.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return ReviewPage(items=[review_out(r) for r in rows], total=total, page=page, pages=math.ceil(total / page_size), average=average, distribution=distribution)


@router.get("/products/{product_id}/review", response_model=MyReviewOut, summary="Can I review this product, and what did I write?")
def my_review(product_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = db.scalar(select(Review).where(Review.product_id == product_id, Review.user_id == user.id))
    return MyReviewOut(can_review=has_received(db, user, product_id), review=review_out(existing) if existing else None)


@router.put("/products/{product_id}/review", response_model=ReviewOut, summary="Write or edit my review (delivered purchases only)")
def save_review(product_id: uuid.UUID, body: ReviewIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _active_product(db, product_id)
    if not has_received(db, user, product_id):
        raise HTTPException(403, "You can review a product once your order with it has been delivered.")
    review = db.scalar(select(Review).where(Review.product_id == product_id, Review.user_id == user.id))
    if review:
        review.rating, review.title, review.comment = body.rating, body.title, body.comment
    else:
        review = Review(product_id=product_id, user_id=user.id, rating=body.rating, title=body.title, comment=body.comment)
        db.add(review)
    db.commit()
    db.refresh(review)
    return review_out(review)


@router.delete("/products/{product_id}/review", status_code=204, summary="Delete my review")
def delete_review(product_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    review = db.scalar(select(Review).where(Review.product_id == product_id, Review.user_id == user.id))
    if not review:
        raise HTTPException(404, "You haven't reviewed this product.")
    db.delete(review)
    db.commit()
    return Response(status_code=204)
