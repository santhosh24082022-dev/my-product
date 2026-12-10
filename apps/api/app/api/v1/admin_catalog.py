import uuid
import re
import secrets
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_admin
from app.api.v1.catalog import category_counts, category_out
from app.db.session import get_db
from app.models import Category, Product, ProductImage
from app.schemas.catalog import CategoryIn, CategoryOut, ImageOut, ProductIn, ProductOut, ProductPage
from app.services.catalog import unique_slug
from app.services.uploads import delete_image_file, save_image

router = APIRouter(prefix="/admin", tags=["admin-catalog"], dependencies=[Depends(require_admin)])
MAX_IMAGES = 8


# ---- categories --------------------------------------------------------------------------------
def _check_parent(db: Session, parent_id: Optional[uuid.UUID], self_id: Optional[uuid.UUID] = None) -> None:
    if parent_id is None:
        return
    if parent_id == self_id:
        raise HTTPException(422, "A category can't be its own parent")
    parent = db.get(Category, parent_id)
    if not parent:
        raise HTTPException(422, "Parent category not found")
    if parent.parent_id is not None:
        raise HTTPException(422, "Categories can only be nested one level deep")
    if self_id is not None and db.scalar(select(func.count()).select_from(Category).where(Category.parent_id == self_id)):
        raise HTTPException(422, "This category has subcategories, so it can't become a subcategory")


@router.get("/categories", response_model=List[CategoryOut], summary="All categories, including inactive")
def list_categories(db: Session = Depends(get_db)):
    counts = category_counts(db)
    return [category_out(c, counts) for c in db.scalars(select(Category).order_by(Category.name))]


@router.post("/categories", response_model=CategoryOut, status_code=201, summary="Create a category")
def create_category(data: CategoryIn, db: Session = Depends(get_db)):
    _check_parent(db, data.parent_id)
    cat = Category(**data.model_dump(), slug=unique_slug(db, Category, data.name))
    db.add(cat)
    db.commit()
    return category_out(cat, {})


@router.put("/categories/{category_id}", response_model=CategoryOut, summary="Update a category")
def update_category(category_id: uuid.UUID, data: CategoryIn, db: Session = Depends(get_db)):
    cat = db.get(Category, category_id)
    if not cat:
        raise HTTPException(404, "Category not found")
    _check_parent(db, data.parent_id, category_id)
    if data.name != cat.name:
        cat.slug = unique_slug(db, Category, data.name, exclude_id=cat.id)
    for k, v in data.model_dump().items():
        setattr(cat, k, v)
    db.commit()
    return category_out(cat, category_counts(db))


@router.delete("/categories/{category_id}", status_code=204, summary="Delete a category")
def delete_category(category_id: uuid.UUID, db: Session = Depends(get_db)):
    cat = db.get(Category, category_id)
    if not cat:
        raise HTTPException(404, "Category not found")
    in_use = db.scalar(select(func.count()).select_from(Product).where(Product.category_id == category_id))
    if in_use:
        raise HTTPException(409, f"{in_use} product(s) use this category. Move or delete them first, or deactivate the category.")
    for child in list(cat.children):
        child.parent_id = None
    db.delete(cat)
    db.commit()
    return Response(status_code=204)


# ---- products ----------------------------------------------------------------------------------
def _validate_category(db: Session, category_id: Optional[uuid.UUID]) -> None:
    if category_id is not None and not db.get(Category, category_id):
        raise HTTPException(422, "Category not found")


def _sku_taken(db: Session, sku: str, exclude_id: Optional[uuid.UUID] = None) -> bool:
    found = db.scalar(select(Product.id).where(Product.sku == sku))
    return found is not None and found != exclude_id


def _generate_sku(db: Session, name: str) -> str:
    """e.g. "CMF Nothing 2 Pro" -> "CN2P-7K3Q9X": initials of the name plus a random suffix, unique."""
    initials = "".join(w[0] for w in re.findall(r"[A-Za-z0-9]+", name))[:4].upper() or "PRD"
    while True:
        sku = f"{initials}-" + "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
        if not _sku_taken(db, sku):
            return sku


def _load(db: Session, product_id: uuid.UUID) -> Product:
    p = db.scalar(
        select(Product).where(Product.id == product_id).options(selectinload(Product.images), selectinload(Product.category))
    )
    if not p:
        raise HTTPException(404, "Product not found")
    return p


@router.get("/products", response_model=ProductPage, summary="All products, including inactive")
def list_products(
    q: Optional[str] = Query(default=None, max_length=100),
    category_id: Optional[uuid.UUID] = None,
    status: Optional[str] = Query(default=None, pattern="^(active|inactive|out_of_stock)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(Product)
    if q:
        term = f"%{q.strip().replace('%', '').replace('_', '')}%"
        stmt = stmt.where(or_(Product.name.ilike(term), Product.sku.ilike(term)))
    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)
    if status == "active":
        stmt = stmt.where(Product.is_active.is_(True))
    elif status == "inactive":
        stmt = stmt.where(Product.is_active.is_(False))
    elif status == "out_of_stock":
        stmt = stmt.where(Product.stock == 0)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Product.created_at.desc(), Product.id.desc())
        .options(selectinload(Product.images), selectinload(Product.category))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return ProductPage(items=rows, total=total, page=page, page_size=page_size, pages=-(-total // page_size))


@router.get("/products/{product_id}", response_model=ProductOut, summary="One product")
def get_product(product_id: uuid.UUID, db: Session = Depends(get_db)):
    return _load(db, product_id)


@router.post("/products", response_model=ProductOut, status_code=201, summary="Create a product")
def create_product(data: ProductIn, db: Session = Depends(get_db)):
    _validate_category(db, data.category_id)
    if data.sku and _sku_taken(db, data.sku):
        raise HTTPException(409, "That SKU is already in use")
    fields = data.model_dump()
    fields["sku"] = data.sku or _generate_sku(db, data.name)
    product = Product(**fields, slug=unique_slug(db, Product, data.name))
    db.add(product)
    db.commit()
    return _load(db, product.id)


@router.put("/products/{product_id}", response_model=ProductOut, summary="Update a product")
def update_product(product_id: uuid.UUID, data: ProductIn, db: Session = Depends(get_db)):
    product = _load(db, product_id)
    _validate_category(db, data.category_id)
    if data.sku and _sku_taken(db, data.sku, product.id):
        raise HTTPException(409, "That SKU is already in use")
    if data.name != product.name:
        product.slug = unique_slug(db, Product, data.name, exclude_id=product.id)
    for k, v in data.model_dump().items():
        if k == "sku" and not v:
            continue  # blank on edit keeps the current SKU
        setattr(product, k, v)
    db.commit()
    return _load(db, product.id)


@router.delete("/products/{product_id}", status_code=204, summary="Delete a product")
def delete_product(product_id: uuid.UUID, db: Session = Depends(get_db)):
    product = _load(db, product_id)
    urls = [i.url for i in product.images]
    try:
        db.delete(product)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This product appears in orders, so it can't be deleted. Deactivate it instead.")
    for url in urls:
        delete_image_file(url)
    return Response(status_code=204)


@router.post("/products/{product_id}/images", response_model=ImageOut, status_code=201, summary="Upload a product image")
async def upload_image(product_id: uuid.UUID, file: UploadFile = File(...), db: Session = Depends(get_db)):
    product = _load(db, product_id)
    if len(product.images) >= MAX_IMAGES:
        raise HTTPException(409, f"A product can have at most {MAX_IMAGES} images.")
    url = await save_image(file)
    image = ProductImage(product_id=product.id, url=url, position=max((i.position for i in product.images), default=-1) + 1)
    db.add(image)
    db.commit()
    return image


@router.delete("/products/{product_id}/images/{image_id}", status_code=204, summary="Remove a product image")
def delete_image(product_id: uuid.UUID, image_id: uuid.UUID, db: Session = Depends(get_db)):
    image = db.get(ProductImage, image_id)
    if not image or image.product_id != product_id:
        raise HTTPException(404, "Image not found")
    url = image.url
    db.delete(image)
    db.commit()
    delete_image_file(url)
    return Response(status_code=204)
