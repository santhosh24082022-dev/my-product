from tests.conftest import MISSING  # noqa: E402
import uuid
from datetime import datetime, timezone

import pytest

from app.core.security import create_access_token
from app.models import Order, Payment, Product, RefreshToken, Role, User
from tests.test_shop import ADDR, add, address, headers_for, place  # noqa: F401  (fixtures below are re-exported)
from tests.test_shop import me, shirt, shoe  # noqa: F401


@pytest.fixture()
def admin(client, db):
    role = db.query(Role).filter_by(name="admin").one()
    u = User(email="admin@gmail.com", full_name="Admin", role_id=role.id)
    db.add(u)
    db.commit()
    return {"Authorization": f"Bearer {create_access_token(u.id, 'admin')}"}, u


def make_order(client, me, product, method="cod", qty=1):
    a = address(client, me)
    add(client, me, product, qty)
    return place(client, me, a["id"], method=method).json()["order"]["id"]


def status(client, admin, oid, to, note=None):
    return client.put(f"/api/v1/admin/orders/{oid}/status", json={"status": to, "note": note}, headers=admin[0])


def test_admin_ops_require_admin(client, me):
    for url in ["/admin/orders", "/admin/users", "/admin/overview"]:
        assert client.get(f"/api/v1{url}").status_code == 401
        assert client.get(f"/api/v1{url}", headers=me).status_code == 403
    assert client.put("/api/v1/admin/orders/1/status", json={"status": "shipped"}, headers=me).status_code == 403


def test_order_lifecycle_cod(client, db, admin, me, shirt):
    oid = make_order(client, me, shirt, qty=2)
    o = client.get(f"/api/v1/admin/orders/{oid}", headers=admin[0]).json()
    assert o["customer"]["phone"] == "+911" and o["next_statuses"] == ["processing", "cancelled"]
    assert status(client, admin, oid, "delivered").status_code == 409  # can't skip steps
    for step in ("processing", "shipped"):
        assert status(client, admin, oid, step, "ok").status_code == 200
    r = status(client, admin, oid, "delivered").json()
    assert r["status"] == "delivered" and r["payment_status"] == "succeeded" and r["next_statuses"] == []
    assert [e["status"] for e in r["events"]] == ["pending", "processing", "shipped", "delivered"]
    assert status(client, admin, oid, "cancelled").status_code == 409
    # the customer sees the same timeline and can no longer cancel
    assert client.get(f"/api/v1/orders/{oid}", headers=me).json()["status"] == "delivered"
    assert client.post(f"/api/v1/orders/{oid}/cancel", headers=me).status_code == 409


def test_admin_cancel_restocks(client, db, admin, me, shirt):
    oid = make_order(client, me, shirt, qty=2)
    status(client, admin, oid, "processing")
    r = status(client, admin, oid, "cancelled", "Out of courier range")
    assert r.status_code == 200 and r.json()["events"][-1]["note"] == "Out of courier range"
    db.expire_all()
    assert db.get(Product, shirt.id).stock == 5 and db.get(Product, shirt.id).sold_count == 0
    assert status(client, admin, oid, "processing").status_code == 409  # cancelled is final
    assert client.get(f"/api/v1/admin/orders/{MISSING}", headers=admin[0]).status_code == 404
    assert status(client, admin, oid, "bogus").status_code == 422


def test_card_orders_cannot_be_cancelled_by_admin_once_paid(client, db, admin, me, shirt):
    from app.services import orders as svc

    oid = make_order(client, me, shirt)
    order = db.get(Order, uuid.UUID(oid))
    order.payment_method = "stripe"
    db.commit()
    assert client.get(f"/api/v1/admin/orders/{oid}", headers=admin[0]).json()["next_statuses"] == ["cancelled"]  # unpaid card order
    svc.mark_paid(db, order)
    o = client.get(f"/api/v1/admin/orders/{oid}", headers=admin[0]).json()
    assert o["status"] == "paid" and o["next_statuses"] == ["processing"]
    assert status(client, admin, oid, "cancelled").status_code == 409


def test_order_list_filters(client, db, admin, me, shirt, shoe):
    a = address(client, me)
    ids = []
    for p in (shirt, shoe):
        add(client, me, p)
        ids.append(place(client, me, a["id"]).json()["order"]["id"])
    other = headers_for(db, "+9199")
    db.query(User).filter_by(phone="+9199").one().full_name = "Zoya"
    db.commit()
    a2 = address(client, other)
    add(client, other, shirt)
    ids.append(place(client, other, a2["id"]).json()["order"]["id"])
    h = admin[0]
    assert client.get("/api/v1/admin/orders", headers=h).json()["total"] == 3
    assert client.get("/api/v1/admin/orders?q=zoya", headers=h).json()["total"] == 1
    assert client.get("/api/v1/admin/orders?q=%2B911", headers=h).json()["total"] == 2
    assert client.get(f"/api/v1/admin/orders?q=%23{ids[1][:8]}", headers=h).json()["items"][0]["id"] == ids[1]  # order number = start of the id
    status(client, admin, ids[0], "processing")
    page = client.get("/api/v1/admin/orders?status=processing", headers=h).json()
    assert [i["id"] for i in page["items"]] == [ids[0]] and page["items"][0]["customer"]["phone"] == "+911"
    assert client.get("/api/v1/admin/orders?page_size=2", headers=h).json()["pages"] == 2


def test_users_list_and_deactivate(client, db, admin, me, shirt):
    oid = make_order(client, me, shirt, qty=2)
    h, adm = admin
    users = client.get("/api/v1/admin/users", headers=h).json()
    cust = next(u for u in users["items"] if u["phone"] == "+911")
    assert cust["order_count"] == 1 and cust["total_spent"] == 0  # pending COD isn't confirmed revenue yet
    status(client, admin, oid, "processing")
    cust = next(u for u in client.get("/api/v1/admin/users?q=%2B911", headers=h).json()["items"])
    assert cust["total_spent"] == 100000  # 2 shirts: free shipping and cust["role_name"] == "user"
    assert client.get("/api/v1/admin/users?role=admin", headers=h).json()["total"] == 1
    assert client.get("/api/v1/admin/users?role=root", headers=h).status_code == 422

    assert client.put(f"/api/v1/admin/users/{adm.id}/active", json={"is_active": False}, headers=h).status_code == 409
    db.add(RefreshToken(user_id=uuid.UUID(cust["id"]), jti="j1", expires_at=datetime(2099, 1, 1, tzinfo=timezone.utc)))
    db.commit()
    r = client.put(f"/api/v1/admin/users/{cust['id']}/active", json={"is_active": False}, headers=h)
    assert r.status_code == 200 and r.json()["is_active"] is False
    assert client.get("/api/v1/cart", headers=me).status_code == 401  # locked out immediately
    db.expire_all()
    assert db.query(RefreshToken).filter_by(jti="j1").one().revoked_at is not None
    assert client.put(f"/api/v1/admin/users/{cust['id']}/active", json={"is_active": True}, headers=h).json()["is_active"] is True
    assert client.put(f"/api/v1/admin/users/{uuid.uuid4()}/active", json={"is_active": True}, headers=h).status_code == 404
    assert client.put("/api/v1/admin/users/999/active", json={"is_active": True}, headers=h).status_code == 422  # ids are UUIDs now (and the old numbers are not valid ones)
    assert uuid.UUID(cust["id"]).version == 4  # never a guessable sequence number


def test_overview_numbers(client, db, admin, me, shirt, shoe):
    h = admin[0]
    empty = client.get("/api/v1/admin/overview", headers=h).json()
    assert empty["revenue"] == 0 and empty["orders_total"] == 0 and len(empty["last_7_days"]) == 7
    assert empty["customers"] == 1 and empty["products_active"] == 2 and empty["recent_orders"] == []
    assert [p["sku"] for p in empty["low_stock"]] == ["S2", "S1"]  # stock 2 and 5 are both at/below the threshold

    first = make_order(client, me, shirt, qty=2)  # 100000
    second = make_order(client, me, shoe)  # 150000
    status(client, admin, first, "processing")
    o = client.get("/api/v1/admin/overview", headers=h).json()
    assert o["orders_total"] == 2 and o["orders_pending"] == 1
    assert o["revenue"] == 100000 and o["revenue_30d"] == 100000  # only confirmed orders count
    assert {s["status"]: s["count"] for s in o["by_status"]} == {"pending": 1, "processing": 1}
    today = o["last_7_days"][-1]
    assert today["revenue"] == 100000 and today["orders"] == 1 and sum(d["orders"] for d in o["last_7_days"]) == 1
    assert [r["id"] for r in o["recent_orders"]] == [second, first]
    status(client, admin, second, "cancelled")
    assert client.get("/api/v1/admin/overview", headers=h).json()["orders_pending"] == 0
