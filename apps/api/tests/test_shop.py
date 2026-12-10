from tests.conftest import MISSING  # noqa: E402
from types import SimpleNamespace

import pytest

from app.core.security import create_access_token
from app.models import Coupon, Product, Role, User
from app.services import payments

ADDR = {"full_name": "Asha", "phone": "+919876543210", "line1": "12 MG Road", "city": "Pune", "postal_code": "411001"}


def headers_for(db, phone="+911"):
    role = db.query(Role).filter_by(name="user").one()
    u = User(phone=phone, full_name="Cust", role_id=role.id)
    db.add(u)
    db.commit()
    return {"Authorization": f"Bearer {create_access_token(u.id, 'user')}"}


@pytest.fixture()
def me(client, db):
    return headers_for(db)


@pytest.fixture()
def shirt(db):
    p = Product(name="Shirt", slug="shirt", sku="S1", price=50000, stock=5)
    db.add(p)
    db.commit()
    return p


@pytest.fixture()
def shoe(db):
    p = Product(name="Shoe", slug="shoe", sku="S2", price=200000, discount_price=150000, stock=2)
    db.add(p)
    db.commit()
    return p


def add(client, me, product, qty=1):
    return client.post("/api/v1/cart/items", json={"product_id": product.id, "quantity": qty}, headers=me)


def address(client, me, **over):
    return client.post("/api/v1/addresses", json={**ADDR, **over}, headers=me).json()


# ---- cart ----------------------------------------------------------------------------------------
def test_shop_endpoints_need_login(client):
    for method, url in [("get", "/cart"), ("get", "/wishlist"), ("get", "/addresses"), ("get", "/orders"), ("post", "/orders")]:
        assert getattr(client, method)(f"/api/v1{url}").status_code == 401


def test_cart_add_merge_set_remove(client, me, shirt, shoe):
    assert client.get("/api/v1/cart", headers=me).json()["items"] == []
    add(client, me, shirt, 2)
    cart = add(client, me, shirt, 1).json()
    assert cart["items"][0]["quantity"] == 3 and cart["subtotal"] == 150000
    cart = add(client, me, shoe).json()
    assert cart["item_count"] == 4 and cart["subtotal"] == 150000 + 150000  # sale price used
    line = next(i for i in cart["items"] if i["product_id"] == str(shoe.id))
    assert line["unit_price"] == 150000 and line["original_price"] == 200000
    cart = client.put(f"/api/v1/cart/items/{shirt.id}", json={"quantity": 1}, headers=me).json()
    assert cart["subtotal"] == 50000 + 150000
    cart = client.delete(f"/api/v1/cart/items/{shirt.id}", headers=me).json()
    assert [i["product_id"] for i in cart["items"]] == [str(shoe.id)]
    assert client.delete("/api/v1/cart", headers=me).json()["items"] == []


def test_cart_stock_and_limits(client, me, shoe, db):
    assert add(client, me, shoe, 3).status_code == 409  # only 2 in stock
    assert add(client, me, shoe, 2).status_code == 200
    assert add(client, me, shoe, 1).status_code == 409  # would make 3
    assert client.put(f"/api/v1/cart/items/{MISSING}", json={"quantity": 1}, headers=me).status_code == 404
    assert client.post("/api/v1/cart/items", json={"product_id": MISSING}, headers=me).status_code == 404
    db.get(Product, shoe.id).is_active = False
    db.commit()
    assert add(client, me, shoe).status_code == 404
    cart = client.get("/api/v1/cart", headers=me).json()
    assert cart["has_issues"] and cart["items"][0]["available"] is False and cart["subtotal"] == 0


def test_carts_are_per_user(client, db, me, shirt):
    add(client, me, shirt)
    other = headers_for(db, "+912")
    assert client.get("/api/v1/cart", headers=other).json()["items"] == []


# ---- wishlist ------------------------------------------------------------------------------------
def test_wishlist(client, me, shirt, shoe):
    assert client.put(f"/api/v1/wishlist/{shirt.id}", headers=me).json()["product_ids"] == [str(shirt.id)]
    client.put(f"/api/v1/wishlist/{shirt.id}", headers=me)  # idempotent
    w = client.put(f"/api/v1/wishlist/{shoe.id}", headers=me).json()
    assert w["product_ids"] == [str(shoe.id), str(shirt.id)] and w["items"][0]["name"] == "Shoe"
    assert client.put(f"/api/v1/wishlist/{MISSING}", headers=me).status_code == 404
    assert client.delete(f"/api/v1/wishlist/{shoe.id}", headers=me).json()["product_ids"] == [str(shirt.id)]


# ---- addresses -----------------------------------------------------------------------------------
def test_addresses_default_and_ownership(client, db, me):
    a = address(client, me)
    assert a["is_default"] is True  # first one
    b = address(client, me, line1="Other", is_default=True)
    listed = client.get("/api/v1/addresses", headers=me).json()
    assert [x["id"] for x in listed] == [b["id"], a["id"]] and listed[1]["is_default"] is False
    stranger = headers_for(db, "+913")
    assert client.put(f"/api/v1/addresses/{a['id']}", json=ADDR, headers=stranger).status_code == 404
    assert client.delete(f"/api/v1/addresses/{a['id']}", headers=stranger).status_code == 404
    assert client.delete(f"/api/v1/addresses/{b['id']}", headers=me).status_code == 204
    assert client.get("/api/v1/addresses", headers=me).json()[0]["is_default"] is True  # promoted
    assert client.post("/api/v1/addresses", json={**ADDR, "postal_code": "1"}, headers=me).status_code == 422


# ---- checkout ------------------------------------------------------------------------------------
def place(client, me, addr_id, method="cod", coupon=None, key=None):
    h = dict(me, **({"Idempotency-Key": key} if key else {}))
    return client.post("/api/v1/orders", json={"address_id": addr_id, "payment_method": method, "coupon_code": coupon}, headers=h)


def test_cod_order_snapshots_decrements_stock_and_clears_cart(client, db, me, shirt, shoe):
    a = address(client, me)
    add(client, me, shirt, 2)
    add(client, me, shoe, 1)
    r = place(client, me, a["id"])
    assert r.status_code == 201, r.text
    o = r.json()["order"]
    assert r.json()["payment_url"] is None
    assert o["subtotal"] == 100000 + 150000 and o["shipping"] == 0 and o["total"] == 250000  # over free-shipping line
    assert o["status"] == "pending" and o["payment_status"] == "pending" and o["address"]["city"] == "Pune"
    assert {i["name"] for i in o["items"]} == {"Shirt", "Shoe"}
    assert [e["status"] for e in o["events"]] == ["pending"]
    db.expire_all()
    assert db.get(Product, shirt.id).stock == 3 and db.get(Product, shirt.id).sold_count == 2
    assert client.get("/api/v1/cart", headers=me).json()["items"] == []
    # editing the product later doesn't change the order
    db.get(Product, shirt.id).price = 1
    db.commit()
    prices = {i["name"]: i["unit_price"] for i in client.get(f"/api/v1/orders/{o['id']}", headers=me).json()["items"]}
    assert prices == {"Shirt": 50000, "Shoe": 150000}


def test_shipping_charged_under_threshold(client, me, shirt):
    a = address(client, me)
    add(client, me, shirt, 1)
    assert place(client, me, a["id"]).json()["order"]["shipping"] == 4900


def test_order_validation(client, db, me, shirt, shoe):
    a = address(client, me)
    assert place(client, me, a["id"]).status_code == 422  # empty cart
    add(client, me, shirt)
    assert place(client, me, MISSING).status_code == 422  # unknown address
    other = headers_for(db, "+914")
    foreign = address(client, other)
    assert place(client, me, foreign["id"]).status_code == 422  # someone else's address
    assert place(client, me, a["id"], method="stripe").status_code == 422  # stripe not configured
    assert client.post("/api/v1/orders", json={"address_id": a["id"], "payment_method": "paypal"}, headers=me).status_code == 422
    db.get(Product, shirt.id).stock = 0  # went out of stock after being added
    db.commit()
    r = place(client, me, a["id"])
    assert r.status_code == 409 and "Shirt" in r.json()["detail"]


def test_idempotency_key_prevents_duplicate_orders(client, db, me, shirt):
    a = address(client, me)
    add(client, me, shirt, 2)
    first = place(client, me, a["id"], key="abc").json()["order"]["id"]
    add(client, me, shirt, 1)
    again = place(client, me, a["id"], key="abc")
    assert again.status_code == 201 and again.json()["order"]["id"] == first
    db.expire_all()
    assert db.get(Product, shirt.id).stock == 3  # stock only taken once
    assert client.get("/api/v1/orders", headers=me).json()["total"] == 1


def test_coupons(client, db, me, shirt):
    db.add_all(
        [
            Coupon(code="TEN", discount_type="percent", value=10),
            Coupon(code="FLAT", discount_type="fixed", value=999999),
            Coupon(code="BIG", discount_type="fixed", value=100, min_order=900000),
            Coupon(code="USED", discount_type="fixed", value=100, max_uses=1, used_count=1),
            Coupon(code="OFF", discount_type="fixed", value=100, is_active=False),
        ]
    )
    db.commit()
    a = address(client, me)
    add(client, me, shirt, 2)  # 100000
    q = lambda code: client.post("/api/v1/checkout/quote", json={"coupon_code": code}, headers=me)  # noqa: E731
    assert q("ten").json() == {"subtotal": 100000, "discount": 10000, "shipping": 0, "total": 90000, "coupon_code": "TEN"}
    assert q("FLAT").json()["total"] == 0  # discount can't exceed the subtotal
    for bad in ("NOPE", "BIG", "USED", "OFF"):
        assert q(bad).status_code == 422
    assert client.post("/api/v1/checkout/quote", json={}, headers=me).json()["total"] == 100000
    o = place(client, me, a["id"], coupon="TEN").json()["order"]
    assert o["discount"] == 10000 and o["coupon_code"] == "TEN" and o["total"] == 90000
    db.expire_all()
    assert db.query(Coupon).filter_by(code="TEN").one().used_count == 1


def test_cancel_restocks_and_blocks_repeat(client, db, me, shirt):
    a = address(client, me)
    add(client, me, shirt, 2)
    oid = place(client, me, a["id"]).json()["order"]["id"]
    db.expire_all()
    assert db.get(Product, shirt.id).stock == 3
    r = client.post(f"/api/v1/orders/{oid}/cancel", headers=me)
    assert r.status_code == 200 and r.json()["status"] == "cancelled" and r.json()["payment_status"] == "failed"
    assert [e["status"] for e in r.json()["events"]] == ["pending", "cancelled"]
    db.expire_all()
    assert db.get(Product, shirt.id).stock == 5 and db.get(Product, shirt.id).sold_count == 0  # fully undone
    assert client.post(f"/api/v1/orders/{oid}/cancel", headers=me).status_code == 409  # already cancelled


def test_orders_are_private_and_paginated(client, db, me, shirt):
    a = address(client, me)
    for _ in range(3):
        add(client, me, shirt)
        place(client, me, a["id"])
    page = client.get("/api/v1/orders?page_size=2", headers=me).json()
    assert page["total"] == 3 and page["pages"] == 2 and len(page["items"]) == 2
    assert page["items"][0]["created_at"] >= page["items"][1]["created_at"] and page["items"][0]["item_count"] == 1
    other = headers_for(db, "+915")
    oid = page["items"][0]["id"]
    assert client.get(f"/api/v1/orders/{oid}", headers=other).status_code == 404
    assert client.post(f"/api/v1/orders/{oid}/cancel", headers=other).status_code == 404
    assert client.get("/api/v1/orders", headers=other).json()["total"] == 0


# ---- stripe (faked) ------------------------------------------------------------------------------
@pytest.fixture()
def fake_stripe(monkeypatch):
    state = SimpleNamespace(created=[], expired=[], paid=False)
    monkeypatch.setattr(payments, "stripe_enabled", lambda: True)

    def create(order):
        state.created.append(order.id)
        return SimpleNamespace(id=f"cs_{order.id}", url=f"https://pay.test/cs_{order.id}")

    monkeypatch.setattr(payments, "create_checkout_session", create)
    monkeypatch.setattr(
        payments,
        "retrieve_session",
        lambda sid: SimpleNamespace(id=sid, url="https://pay.test/" + sid, payment_status="paid" if state.paid else "unpaid"),
    )
    monkeypatch.setattr(payments, "expire_session", lambda sid: state.expired.append(sid))
    return state


def test_stripe_flow_pending_until_paid(client, db, me, shirt, fake_stripe):
    assert client.get("/api/v1/checkout/config").json()["stripe_enabled"] is True
    a = address(client, me)
    add(client, me, shirt, 2)
    r = place(client, me, a["id"], method="stripe").json()
    o = r["order"]
    assert r["payment_url"] == f"https://pay.test/cs_{o['id']}" and o["status"] == "pending"
    db.expire_all()
    assert db.get(Product, shirt.id).sold_count == 0  # not sold until paid
    synced = client.post(f"/api/v1/orders/{o['id']}/sync-payment", headers=me).json()
    assert synced["status"] == "pending"  # not paid yet
    fake_stripe.paid = True
    synced = client.post(f"/api/v1/orders/{o['id']}/sync-payment", headers=me).json()
    assert synced["status"] == "paid" and synced["payment_status"] == "succeeded"
    assert [e["status"] for e in synced["events"]] == ["pending", "paid"]
    assert client.post(f"/api/v1/orders/{o['id']}/sync-payment", headers=me).json()["status"] == "paid"  # idempotent
    db.expire_all()
    assert db.get(Product, shirt.id).sold_count == 2
    assert client.post(f"/api/v1/orders/{o['id']}/cancel", headers=me).status_code == 409  # paid: no self-serve cancel


def test_stripe_failure_to_start_cancels_order(client, db, me, shirt, fake_stripe, monkeypatch):
    from fastapi import HTTPException

    def boom(order):
        raise HTTPException(502, "nope")

    monkeypatch.setattr(payments, "create_checkout_session", boom)
    a = address(client, me)
    add(client, me, shirt, 2)
    assert place(client, me, a["id"], method="stripe").status_code == 502
    db.expire_all()
    assert db.get(Product, shirt.id).stock == 5  # stock released
    assert client.get("/api/v1/orders", headers=me).json()["items"][0]["status"] == "cancelled"


def test_cancelling_stripe_order_expires_session(client, me, shirt, fake_stripe):
    a = address(client, me)
    add(client, me, shirt)
    o = place(client, me, a["id"], method="stripe").json()["order"]
    client.post(f"/api/v1/orders/{o['id']}/cancel", headers=me)
    assert fake_stripe.expired == [f"cs_{o['id']}"]


def test_webhook_unconfigured_or_bad_signature(client):
    assert client.post("/api/v1/payments/stripe/webhook", content=b"{}", headers={"stripe-signature": "x"}).status_code == 503
