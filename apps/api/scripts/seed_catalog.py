"""Optional demo data for development: `python -m scripts.seed_catalog`. Safe to re-run (skips existing SKUs)."""
from sqlalchemy import select

from app.db.session import SessionLocal
from app.models import Category, Product
from app.services.catalog import unique_slug

# (name, parent) and (name, sku, price in minor units, sale price, stock, category, featured, description)
CATEGORIES = [("Clothing", None), ("Shoes", None), ("Accessories", None), ("T-Shirts", "Clothing"), ("Jackets", "Clothing")]
PRODUCTS = [
    ("Classic Cotton Tee", "TEE-001", 79900, 59900, 40, "T-Shirts", True, "Soft 100% cotton crew-neck tee."),
    ("Graphic Print Tee", "TEE-002", 99900, None, 25, "T-Shirts", False, "Relaxed fit with a bold front print."),
    ("Denim Jacket", "JKT-001", 349900, 279900, 12, "Jackets", True, "Mid-weight denim with a washed finish."),
    ("Windbreaker", "JKT-002", 259900, None, 3, "Jackets", False, "Packable, water-resistant shell."),
    ("Everyday Sneakers", "SHO-001", 499900, 399900, 30, "Shoes", True, "Lightweight sneakers for all-day wear."),
    ("Leather Loafers", "SHO-002", 699900, None, 0, "Shoes", False, "Hand-finished leather loafers."),
    ("Canvas Backpack", "ACC-001", 189900, None, 18, "Accessories", True, "20L backpack with laptop sleeve."),
    ("Leather Belt", "ACC-002", 129900, 99900, 22, "Accessories", False, "Full-grain leather belt."),
]


def main() -> None:
    with SessionLocal() as db:
        cats = {}
        for name, parent in CATEGORIES:
            cat = db.scalar(select(Category).where(Category.name == name))
            if not cat:
                cat = Category(name=name, slug=unique_slug(db, Category, name), parent_id=cats[parent].id if parent else None)
                db.add(cat)
                db.flush()
            cats[name] = cat
        added = 0
        for name, sku, price, sale, stock, cat, featured, desc in PRODUCTS:
            if db.scalar(select(Product.id).where(Product.sku == sku)):
                continue
            db.add(Product(name=name, sku=sku, slug=unique_slug(db, Product, name), price=price, discount_price=sale,
                           stock=stock, category_id=cats[cat].id, is_featured=featured, description=desc))
            db.flush()
            added += 1
        db.commit()
    print(f"Seeded {len(CATEGORIES)} categories and {added} new products.")


if __name__ == "__main__":
    main()
