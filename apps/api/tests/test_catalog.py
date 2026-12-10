from tests.conftest import MISSING  # noqa: E402
import pytest

from app.core.security import create_access_token
from app.models import Role, User
from app.services import uploads

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64


@pytest.fixture()
def admin(client, db):
    role = db.query(Role).filter_by(name="admin").one()
    user = User(email="admin@gmail.com", full_name="Admin", role_id=role.id)
    db.add(user)
    db.commit()
    return {"Authorization": f"Bearer {create_access_token(user.id, 'admin')}"}


@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(uploads, "UPLOAD_ROOT", tmp_path)


def product(client, admin, **over):
    body = {"name": "Blue Shirt", "sku": "SKU-1", "price": 1000, "stock": 5, **over}
    return client.post("/api/v1/admin/products", json=body, headers=admin)


def test_admin_endpoints_require_admin(client, db):
    assert client.get("/api/v1/admin/products").status_code == 401
    role = db.query(Role).filter_by(name="user").one()
    u = User(phone="+911", full_name="C", role_id=role.id)
    db.add(u)
    db.commit()
    h = {"Authorization": f"Bearer {create_access_token(u.id, 'user')}"}
    assert client.get("/api/v1/admin/products", headers=h).status_code == 403
    assert client.post("/api/v1/admin/categories", json={"name": "x"}, headers=h).status_code == 403


def test_category_crud_slugs_and_nesting(client, admin):
    a = client.post("/api/v1/admin/categories", json={"name": "Men's Wear"}, headers=admin).json()
    assert a["slug"] == "men-s-wear"
    b = client.post("/api/v1/admin/categories", json={"name": "Men's Wear"}, headers=admin).json()
    assert b["slug"] == "men-s-wear-2"
    child = client.post("/api/v1/admin/categories", json={"name": "Shirts", "parent_id": a["id"]}, headers=admin)
    assert child.status_code == 201
    grandchild = client.post("/api/v1/admin/categories", json={"name": "Polo", "parent_id": child.json()["id"]}, headers=admin)
    assert grandchild.status_code == 422  # one level only
    self_parent = client.put(f"/api/v1/admin/categories/{a['id']}", json={"name": "X", "parent_id": a["id"]}, headers=admin)
    assert self_parent.status_code == 422
    renamed = client.put(f"/api/v1/admin/categories/{a['id']}", json={"name": "Menswear"}, headers=admin).json()
    assert renamed["slug"] == "menswear"
    assert client.delete(f"/api/v1/admin/categories/{b['id']}", headers=admin).status_code == 204
    assert client.delete(f"/api/v1/admin/categories/{MISSING}", headers=admin).status_code == 404


def test_cannot_delete_category_in_use(client, admin):
    c = client.post("/api/v1/admin/categories", json={"name": "Shoes"}, headers=admin).json()
    assert product(client, admin, category_id=c["id"]).status_code == 201
    r = client.delete(f"/api/v1/admin/categories/{c['id']}", headers=admin)
    assert r.status_code == 409


def test_product_validation(client, admin):
    assert product(client, admin, price=-1).status_code == 422
    assert product(client, admin, price=100, discount_price=100).status_code == 422
    assert product(client, admin, category_id=MISSING).status_code == 422
    assert product(client, admin).status_code == 201
    assert product(client, admin).status_code == 409  # duplicate SKU


def test_product_update_and_slug(client, admin):
    p = product(client, admin).json()
    assert p["slug"] == "blue-shirt"
    body = {"name": "Red Shirt", "sku": "SKU-1", "price": 2000, "discount_price": 1500, "stock": 0, "is_featured": True}
    u = client.put(f"/api/v1/admin/products/{p['id']}", json=body, headers=admin).json()
    assert (u["slug"], u["price"], u["discount_price"], u["is_featured"]) == ("red-shirt", 2000, 1500, True)


def test_public_catalog_hides_inactive(client, admin):
    product(client, admin, name="Visible", sku="A")
    product(client, admin, name="Hidden", sku="B", is_active=False)
    names = [p["name"] for p in client.get("/api/v1/catalog/products").json()["items"]]
    assert names == ["Visible"]
    assert client.get("/api/v1/catalog/products/hidden").status_code == 404
    assert client.get("/api/v1/catalog/products/visible").status_code == 200
    all_admin = client.get("/api/v1/admin/products", headers=admin).json()
    assert all_admin["total"] == 2


def test_search_filter_sort_paginate(client, admin):
    cat = client.post("/api/v1/admin/categories", json={"name": "Tops"}, headers=admin).json()
    sub = client.post("/api/v1/admin/categories", json={"name": "Tees", "parent_id": cat["id"]}, headers=admin).json()
    product(client, admin, name="Cheap Tee", sku="1", price=500, category_id=sub["id"])
    product(client, admin, name="Pricey Jacket", sku="2", price=9000, discount_price=8000, category_id=cat["id"])
    product(client, admin, name="Sold Out Cap", sku="3", price=700, stock=0)
    get = lambda **p: client.get("/api/v1/catalog/products", params=p).json()  # noqa: E731
    assert [x["name"] for x in get(q="tee")["items"]] == ["Cheap Tee"]
    assert get(q="2")["total"] == 1  # SKU match
    assert get(category="tops")["total"] == 2  # includes subcategory
    assert get(category="tees")["total"] == 1
    assert get(category="nope")["total"] == 0
    assert [x["name"] for x in get(sort="price_desc")["items"]][0] == "Pricey Jacket"
    assert [x["name"] for x in get(sort="price_asc")["items"]][0] == "Cheap Tee"
    assert get(min_price=600, max_price=7500)["total"] == 1  # discounted jacket (8000) is above, cap (700) fits
    assert get(in_stock=True)["total"] == 2
    page = get(page_size=2, page=2)
    assert (page["total"], page["pages"], len(page["items"])) == (3, 2, 1)
    assert client.get("/api/v1/catalog/products", params={"page_size": 500}).status_code == 422


def test_category_counts_public(client, admin):
    c = client.post("/api/v1/admin/categories", json={"name": "Hats"}, headers=admin).json()
    client.post("/api/v1/admin/categories", json={"name": "Off", "is_active": False}, headers=admin)
    product(client, admin, category_id=c["id"])
    cats = client.get("/api/v1/catalog/categories").json()
    assert [(x["name"], x["product_count"]) for x in cats] == [("Hats", 1)]


def test_image_upload_rules(client, admin, tmp_path):
    p = product(client, admin).json()
    url = f"/api/v1/admin/products/{p['id']}/images"
    ok = client.post(url, files={"file": ("a.png", PNG, "image/png")}, headers=admin)
    assert ok.status_code == 201 and ok.json()["url"].startswith("/uploads/") and ok.json()["url"].endswith(".png")
    assert len(list(tmp_path.iterdir())) == 1
    fake = client.post(url, files={"file": ("evil.png", b"<script>alert(1)</script>", "image/png")}, headers=admin)
    assert fake.status_code == 415  # content sniffed, not the claimed type
    big = client.post(url, files={"file": ("b.png", PNG + b"0" * (5 * 1024 * 1024), "image/png")}, headers=admin)
    assert big.status_code == 413
    assert client.get(f"/api/v1/catalog/products/{p['slug']}").json()["images"][0]["url"] == ok.json()["url"]
    gone = client.delete(f"{url}/{ok.json()['id']}", headers=admin)
    assert gone.status_code == 204 and list(tmp_path.iterdir()) == []


def test_image_limit_and_delete_product_cleans_files(client, admin, tmp_path):
    p = product(client, admin).json()
    url = f"/api/v1/admin/products/{p['id']}/images"
    for _ in range(8):
        assert client.post(url, files={"file": ("a.png", PNG, "image/png")}, headers=admin).status_code == 201
    assert client.post(url, files={"file": ("a.png", PNG, "image/png")}, headers=admin).status_code == 409
    assert client.delete(f"/api/v1/admin/products/{p['id']}", headers=admin).status_code == 204
    assert list(tmp_path.iterdir()) == []


def test_blank_sku_is_generated(client, admin):
    body = {"name": "CMF Nothing 2 Pro", "price": 2000, "stock": 1}
    a = client.post("/api/v1/admin/products", json=body, headers=admin)
    b = client.post("/api/v1/admin/products", json={**body, "sku": "   "}, headers=admin)
    assert a.status_code == b.status_code == 201
    assert a.json()["sku"].startswith("CN2P-") and len(a.json()["sku"]) == 11
    assert a.json()["sku"] != b.json()["sku"]


def test_blank_sku_on_edit_keeps_the_current_one(client, admin):
    p = product(client, admin, sku="KEEP-ME").json()
    r = client.put(f"/api/v1/admin/products/{p['id']}", json={"name": "Renamed", "price": 1000, "sku": ""}, headers=admin)
    assert r.status_code == 200 and r.json()["sku"] == "KEEP-ME" and r.json()["name"] == "Renamed"


def test_explicit_duplicate_sku_still_rejected(client, admin):
    product(client, admin, sku="DUP")
    assert product(client, admin, name="Other", sku="DUP").status_code == 409
