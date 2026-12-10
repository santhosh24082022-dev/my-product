import uuid
import math
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.api.v1.reviews import author_name
from app.db.session import get_db
from app.models import Coupon, Order, Product, Review
from app.schemas.reviews import AdminReviewOut, AdminReviewPage, CouponBase, CouponCreate, CouponOut

router = APIRouter(prefix="/admin", tags=["admin-engagement"], dependencies=[Depends(require_admin)])


# ---- reviews -----------------------------------------------------------------------------------
@router.get("/reviews", response_model=AdminReviewPage, summary="All reviews for moderation, newest first")
def list_reviews(
    rating: Optional[int] = Query(default=None, ge=1, le=5),
    product_id: Optional[uuid.UUID] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(Review)
    if rating:
        stmt = stmt.where(Review.rating == rating)
    if product_id:
        stmt = stmt.where(Review.product_id == product_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(Review.created_at.desc(), Review.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    names = {p.id: p.name for p in db.scalars(select(Product).where(Product.id.in_({r.product_id for r in rows})))} if rows else {}
    items = [
        AdminReviewOut(
            id=r.id, rating=r.rating, title=r.title, comment=r.comment, author=author_name(r.user), created_at=r.created_at,
            product_id=r.product_id, product_name=names.get(r.product_id, "Deleted product"), user_id=r.user_id,
        )
        for r in rows
    ]
    return AdminReviewPage(items=items, total=total, page=page, pages=math.ceil(total / page_size))


@router.delete("/reviews/{review_id}", status_code=204, summary="Remove a review")
def delete_review(review_id: uuid.UUID, db: Session = Depends(get_db)):
    r = db.get(Review, review_id)
    if not r:
        raise HTTPException(404, "Review not found")
    db.delete(r)
    db.commit()
    return Response(status_code=204)


# ---- coupons -----------------------------------------------------------------------------------
@router.get("/coupons", response_model=List[CouponOut], summary="All coupons, newest first")
def list_coupons(db: Session = Depends(get_db)):
    return db.scalars(select(Coupon).order_by(Coupon.created_at.desc(), Coupon.id.desc())).all()


@router.post("/coupons", response_model=CouponOut, status_code=201, summary="Create a coupon")
def create_coupon(body: CouponCreate, db: Session = Depends(get_db)):
    code = body.code.upper()
    if db.scalar(select(Coupon.id).where(Coupon.code == code)):
        raise HTTPException(409, "A coupon with this code already exists.")
    coupon = Coupon(**{**body.model_dump(), "code": code})
    db.add(coupon)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A coupon with this code already exists.")
    return coupon


@router.put("/coupons/{coupon_id}", response_model=CouponOut, summary="Edit a coupon (the code can't change)")
def update_coupon(coupon_id: uuid.UUID, body: CouponBase, db: Session = Depends(get_db)):
    coupon = db.get(Coupon, coupon_id)
    if not coupon:
        raise HTTPException(404, "Coupon not found")
    if body.max_uses is not None and body.max_uses < coupon.used_count:
        raise HTTPException(422, f"This coupon has already been used {coupon.used_count} times.")
    for k, v in body.model_dump().items():
        setattr(coupon, k, v)
    db.commit()
    return coupon


@router.delete("/coupons/{coupon_id}", status_code=204, summary="Delete a coupon that was never used")
def delete_coupon(coupon_id: uuid.UUID, db: Session = Depends(get_db)):
    coupon = db.get(Coupon, coupon_id)
    if not coupon:
        raise HTTPException(404, "Coupon not found")
    if coupon.used_count > 0 or db.scalar(select(Order.id).where(Order.coupon_code == coupon.code).limit(1)):
        raise HTTPException(409, "This coupon appears on orders, so it can't be deleted. Deactivate it instead.")
    db.delete(coupon)
    db.commit()
    return Response(status_code=204)
