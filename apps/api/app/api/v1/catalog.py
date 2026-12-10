import math
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db.session import get_db
from app.models import Category, Product
from app.schemas.catalog import CategoryOut, ProductOut, ProductPage, ProductSort

router = APIRouter(prefix="/catalog", tags=["catalog"])

_ORDER = {
    "newest": lambda: (Product.created_at.desc(), Product.id.desc()),
    "price_asc": lambda: (func.coalesce(Product.discount_price, Product.price).asc(), Product.id),
    "price_desc": lambda: (func.coalesce(Product.discount_price, Product.price).desc(), Product.id),
    "popular": lambda: (Product.sold_count.desc(), Product.id),
    "name": lambda: (Product.name.asc(), Product.id),
}


def category_counts(db: Session) -> dict:
    rows = db.execute(
        select(Product.category_id, func.count()).where(Product.is_active.is_(True)).group_by(Product.category_id)
    )
    return {cid: n for cid, n in rows if cid is not None}


def category_out(c: Category, counts: dict) -> CategoryOut:
    out = CategoryOut.model_validate(c)
    out.product_count = counts.get(c.id, 0)
    return out


@router.get("/categories", response_model=List[CategoryOut], summary="Active categories")
def list_categories(db: Session = Depends(get_db)):
    counts = category_counts(db)
    cats = db.scalars(select(Category).where(Category.is_active.is_(True)).order_by(Category.name)).all()
    return [category_out(c, counts) for c in cats]


@router.get("/products", response_model=ProductPage, summary="Search and filter active products")
def list_products(
    q: Optional[str] = Query(default=None, max_length=100, description="Matches name, SKU or description"),
    category: Optional[str] = Query(default=None, description="Category slug; includes its subcategories"),
    min_price: Optional[int] = Query(default=None, ge=0),
    max_price: Optional[int] = Query(default=None, ge=0),
    in_stock: bool = False,
    featured: bool = False,
    sort: ProductSort = "newest",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=60),
    db: Session = Depends(get_db),
):
    stmt = select(Product).where(Product.is_active.is_(True))
    if category:
        cat = db.scalar(select(Category).where(Category.slug == category, Category.is_active.is_(True)))
        if not cat:
            return ProductPage(items=[], total=0, page=page, page_size=page_size, pages=0)
        ids = [cat.id] + list(db.scalars(select(Category.id).where(Category.parent_id == cat.id)))
        stmt = stmt.where(Product.category_id.in_(ids))
    if q:
        term = f"%{q.strip().replace('%', '').replace('_', '')}%"
        stmt = stmt.where(or_(Product.name.ilike(term), Product.sku.ilike(term), Product.description.ilike(term)))
    price = func.coalesce(Product.discount_price, Product.price)
    if min_price is not None:
        stmt = stmt.where(price >= min_price)
    if max_price is not None:
        stmt = stmt.where(price <= max_price)
    if in_stock:
        stmt = stmt.where(Product.stock > 0)
    if featured:
        stmt = stmt.where(Product.is_featured.is_(True))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(*_ORDER[sort]())
        .options(selectinload(Product.images), selectinload(Product.category))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return ProductPage(items=rows, total=total, page=page, page_size=page_size, pages=math.ceil(total / page_size))


@router.get("/products/{slug}", response_model=ProductOut, summary="One active product")
def get_product(slug: str, db: Session = Depends(get_db)):
    product = db.scalar(
        select(Product)
        .where(Product.slug == slug, Product.is_active.is_(True))
        .options(selectinload(Product.images), selectinload(Product.category))
    )
    if not product:
        raise HTTPException(404, "Product not found")
    return product
