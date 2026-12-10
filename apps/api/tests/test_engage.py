from tests.conftest import MISSING  # noqa: E402
from datetime import datetime, timedelta, timezone

import pytest

from app.models import Coupon, Product, Role, User
from tests.test_admin_ops import admin, make_order, status  # noqa: F401
from tests.test_shop import headers_for, me, shirt, shoe  # noqa: F401


def deliver(client, admin, oid):
    for s in ("processing", "shipped", "delivered"):
        assert status(client, admin, oid, s).status_code == 200


def review(client, h, pid, rating=5, **extra):
    return client.put(f"/api/v1/products/{pid}/review", json={"rating": rating, **extra}, headers=h)


# ---- reviews -------------------------------------------------------------------------------------
def test_only_delivered_buyers_can_review(client, db, admin, me, shirt, shoe):
    assert review(client, me, shirt.id).status_code == 403  # never bought it
    assert client.get(f"/api/v1/products/{shirt.id}/review", headers=me).json() == {"can_review": False, "review": None}
    oid = make_order(client, me, shirt)
    assert review(client, me, shirt.id).status_code == 403  # ordered, not delivered
    deliver(client, admin, oid)
    assert client.get(f"/api/v1/products/{shirt.id}/review", headers=me).json()["can_review"] is True
    assert review(client, me, shoe.id).status_code == 403  # delivered a different product
    assert review(client, me, shirt.id, 5, title="  Great ", comment="Fits well").status_code == 200
    assert client.put(f"/api/v1/products/{MISSING}/review", json={"rating": 5}, headers=me).status_code == 404
    assert review(client, me, shirt.id, 6).status_code == 422
    assert review(client, me, shirt.id, 0).status_code == 422
    assert client.put(f"/api/v1/products/{shirt.id}/review", json={"rating": 5}).status_code == 401


def test_cancelled_order_does_not_unlock_reviews(client, db, admin, me, shirt):
    oid = make_order(client, me, shirt)
    status(client, admin, oid, "cancelled")
    assert review(client, me, shirt.id).status_code == 403


def test_review_upsert_summary_and_privacy(client, db, admin, me, shirt):
    deliver(client, admin, make_order(client, me, shirt))
    first = review(client, me, shirt.id, 3, title="OK", comment="So-so").json()
    assert first["author"] == "Cust" and first["title"] == "OK"  # single-word name
    edited = review(client, me, shirt.id, 5, comment="Better after a wash").json()
    assert edited["id"] == first["id"] and edited["rating"] == 5 and edited["title"] is None  # edited in place
    other = headers_for(db, "+9188")
    db.query(User).filter_by(phone="+9188").one().full_name = "Ravi Kumar Sharma"
    db.commit()
    deliver(client, admin, make_order(client, other, shirt))
    review(client, other, shirt.id, 2)
    page = client.get(f"/api/v1/catalog/products/{shirt.slug}/reviews").json()  # public
    assert page["total"] == 2 and page["average"] == 3.5 and page["distribution"] == [0, 1, 0, 0, 1]
    assert [r["author"] for r in page["items"]] == ["Ravi S.", "Cust"]  # newest first, last name abbreviated
    assert "user_id" not in page["items"][0]
    assert client.get(f"/api/v1/catalog/products/{shirt.slug}/reviews?page_size=1&page=2").json()["items"][0]["author"] == "Cust"


def test_empty_summary_and_hidden_product(client, db, shirt):
    page = client.get(f"/api/v1/catalog/products/{shirt.slug}/reviews").json()
    assert page == {"items": [], "total": 0, "page": 1, "pages": 0, "average": 0.0, "distribution": [0, 0, 0, 0, 0]}
    shirt.is_active = False
    db.commit()
    assert client.get(f"/api/v1/catalog/products/{shirt.slug}/reviews").status_code == 404


def test_delete_own_and_moderate(client, db, admin, me, shirt):
    deliver(client, admin, make_order(client, me, shirt))
    rid = review(client, me, shirt.id, 1, comment="Terrible").json()["id"]
    h = admin[0]
    listing = client.get("/api/v1/admin/reviews?rating=1", headers=h).json()
    assert listing["total"] == 1 and listing["items"][0]["product_name"] == "Shirt" and listing["items"][0]["comment"] == "Terrible"
    assert client.get("/api/v1/admin/reviews?rating=5", headers=h).json()["total"] == 0
    assert client.get("/api/v1/admin/reviews", headers=me).status_code == 403
    assert client.delete(f"/api/v1/admin/reviews/{rid}", headers=me).status_code == 403
    assert client.delete(f"/api/v1/admin/reviews/{rid}", headers=h).status_code == 204
    assert client.delete(f"/api/v1/admin/reviews/{rid}", headers=h).status_code == 404
    assert client.delete(f"/api/v1/products/{shirt.id}/review", headers=me).status_code == 404  # already gone
    review(client, me, shirt.id, 4)
    assert client.delete(f"/api/v1/products/{shirt.id}/review", headers=me).status_code == 204
    assert client.get(f"/api/v1/products/{shirt.id}/review", headers=me).json()["review"] is None


# ---- coupons -------------------------------------------------------------------------------------
def coupon(client, h, **over):
    return client.post("/api/v1/admin/coupons", json={"code": "summer10", "discount_type": "percent", "value": 10, **over}, headers=h)


def test_coupon_crud_and_validation(client, admin, me):
    h = admin[0]
    assert client.post("/api/v1/admin/coupons", json={"code": "x", "discount_type": "percent", "value": 5}, headers=me).status_code == 403
    r = coupon(client, h, min_order=50000, max_uses=3)
    assert r.status_code == 201 and r.json()["code"] == "SUMMER10" and r.json()["used_count"] == 0
    assert coupon(client, h, code="Summer10").status_code == 409  # case-insensitive duplicate
    assert coupon(client, h, code="ab").status_code == 422
    assert coupon(client, h, code="has space").status_code == 422
    assert coupon(client, h, code="BIG", value=101).status_code == 422
    assert coupon(client, h, code="ZERO", value=0).status_code == 422
    assert coupon(client, h, code="FIXED", discount_type="fixed", value=50000).status_code == 201
    cid = r.json()["id"]
    upd = client.put(f"/api/v1/admin/coupons/{cid}", json={"discount_type": "fixed", "value": 25000, "min_order": 0, "is_active": False}, headers=h)
    assert upd.status_code == 200 and upd.json()["value"] == 25000 and upd.json()["is_active"] is False and upd.json()["code"] == "SUMMER10"
    assert [c["code"] for c in client.get("/api/v1/admin/coupons", headers=h).json()] == ["FIXED", "SUMMER10"]
    assert client.delete(f"/api/v1/admin/coupons/{cid}", headers=h).status_code == 204
    assert client.delete(f"/api/v1/admin/coupons/{cid}", headers=h).status_code == 404
    assert client.put(f"/api/v1/admin/coupons/{MISSING}", json={"discount_type": "fixed", "value": 1}, headers=h).status_code == 404


def test_admin_made_coupon_works_at_checkout_and_locks_deletion(client, db, admin, me, shirt):
    from tests.test_shop import address, add, place

    h = admin[0]
    cid = coupon(client, h, code="WELCOME", value=10, max_uses=1).json()["id"]
    a = address(client, me)
    add(client, me, shirt, 2)
    order = place(client, me, a["id"], coupon="welcome").json()["order"]
    assert order["discount"] == 10000
    assert client.get("/api/v1/admin/coupons", headers=h).json()[0]["used_count"] == 1
    assert client.delete(f"/api/v1/admin/coupons/{cid}", headers=h).status_code == 409  # used: deactivate instead
    low = client.put(f"/api/v1/admin/coupons/{cid}", json={"discount_type": "percent", "value": 10, "max_uses": 1}, headers=h)
    assert low.status_code == 200
    assert client.put(f"/api/v1/admin/coupons/{cid}", json={"discount_type": "percent", "value": 10, "max_uses": 0}, headers=h).status_code == 422
    add(client, me, shirt, 2)
    assert client.post("/api/v1/checkout/quote", json={"coupon_code": "WELCOME"}, headers=me).status_code == 422  # fully redeemed
    expired = coupon(client, h, code="OLD", expires_at=(datetime.now(timezone.utc) - timedelta(days=1)).isoformat()).json()
    assert client.post("/api/v1/checkout/quote", json={"coupon_code": "OLD"}, headers=me).status_code == 422


def test_customers_see_only_usable_coupons(client, admin, me):
    h = admin[0]
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    coupon(client, h, code="LIVE10")
    coupon(client, h, code="OLD", expires_at=past)
    coupon(client, h, code="OFF", is_active=False)
    r = client.get("/api/v1/checkout/coupons", headers=me)
    assert r.status_code == 200
    assert [c["code"] for c in r.json()] == ["LIVE10"]
    assert set(r.json()[0]) == {"code", "discount_type", "value", "min_order", "expires_at"}  # no usage counters leak
    assert client.get("/api/v1/checkout/coupons").status_code == 401
