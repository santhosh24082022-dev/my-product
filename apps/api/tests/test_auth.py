from datetime import timedelta

import pytest

from app.core.config import settings
from app.core.security import hash_password, utcnow
from app.models import OtpChallenge, RefreshToken, Role, User

EMAIL = "bob@example.com"
PASSWORD = "Sup3rsecret"
ADMIN_EMAIL = "admin@gmail.com"
API = "/api/v1/auth"


def signup(client, email=EMAIL, name="Bob", password=PASSWORD):
    return client.post(f"{API}/register", json={"full_name": name, "email": email, "password": password})


def sign_in(client, email=EMAIL, password=PASSWORD):
    return client.post(f"{API}/login", json={"email": email, "password": password})


def verify(client, code):
    return client.post(f"{API}/otp/verify", json={"code": code})


def resend(client):
    return client.post(f"{API}/otp/resend")


def make_user(db, email=EMAIL, password=PASSWORD, role="user", **kw):
    r = db.query(Role).filter_by(name=role).one()
    u = User(email=email, full_name=role.title(), hashed_password=hash_password(password), role_id=r.id, **kw)
    db.add(u)
    db.commit()
    return u


def register_user(client, outbox):
    """Full sign-up: details, then the emailed code. Leaves the client signed in."""
    assert signup(client).status_code == 202
    r = verify(client, outbox.last_code)
    assert r.status_code == 200, r.text
    return r


def set_refresh(client, value):
    client.cookies.delete("refresh_token")  # replace, don't duplicate, the cookie the server set
    client.cookies.set("refresh_token", value)


def code_of(response):
    return response.json()["detail"]["code"]


def expire_code(db):
    db.query(OtpChallenge).update({"code_expires_at": utcnow() - timedelta(seconds=1)})
    db.commit()


def age_last_send(db, seconds):
    db.query(OtpChallenge).update({"last_sent_at": utcnow() - timedelta(seconds=seconds)})
    db.commit()


# ---- sign-up ---------------------------------------------------------------------------------
def test_signup_emails_a_code_and_creates_no_account_yet(client, db, outbox):
    r = signup(client)
    assert r.status_code == 202
    body = r.json()
    assert body["email"] == EMAIL and body["purpose"] == "register"
    assert body["expires_in"] <= settings.otp_expiry_minutes * 60 and body["resends_left"] == settings.otp_max_resends
    assert len(outbox) == 1 and outbox[0][0] == EMAIL and len(outbox[0][1]) == settings.otp_length
    assert db.query(User).count() == 0
    assert client.cookies.get("access_token") is None


def test_signup_completes_only_with_the_code(client, db, outbox):
    signup(client)
    r = verify(client, outbox.last_code)
    assert r.status_code == 200
    assert r.json()["email"] == EMAIL and r.json()["role_name"] == "user"
    assert client.cookies.get("access_token") and client.cookies.get("refresh_token")
    user = db.query(User).one()
    assert user.hashed_password and user.hashed_password != PASSWORD
    assert client.get(f"{API}/me").json()["email"] == EMAIL


def test_signup_rejects_existing_email_and_weak_passwords(client, db, outbox):
    make_user(db)
    assert code_of(signup(client)) == "email_taken"
    assert code_of(signup(client, email=EMAIL.upper())) == "email_taken"
    assert signup(client, email="new@example.com", password="short1").status_code == 422
    assert signup(client, email="new@example.com", password="onlyletters").status_code == 422
    assert signup(client, email="new@example.com", password="12345678").status_code == 422
    assert signup(client, email="not-an-email").status_code == 422
    assert len(outbox) == 0


# ---- admin sign-up -----------------------------------------------------------------------------
ADMIN_CODE = "s3cret-admin-code"


def admin_signup(client, code=ADMIN_CODE, email=ADMIN_EMAIL, password=PASSWORD):
    return client.post(f"{API}/admin/register", json={"full_name": "New Admin", "email": email, "password": password, "admin_code": code})


@pytest.fixture()
def admin_code(monkeypatch):
    monkeypatch.setattr(settings, "admin_signup_code", ADMIN_CODE)


def test_admin_signup_creates_an_admin_after_the_email_code(client, db, outbox, admin_code):
    r = admin_signup(client)
    assert r.status_code == 202 and r.json()["purpose"] == "register"
    assert db.query(User).count() == 0  # nothing until the email is proven
    r = verify(client, outbox.last_code)
    assert r.status_code == 200 and r.json()["role_name"] == "admin"
    assert client.get("/api/v1/admin/me").status_code == 200


def test_admin_signup_needs_the_right_code(client, db, outbox, admin_code):
    r = admin_signup(client, code="wrong")
    assert r.status_code == 403 and code_of(r) == "bad_admin_code"
    assert len(outbox) == 0 and db.query(OtpChallenge).count() == 0


def test_admin_signup_disabled_without_a_configured_code(client, db, outbox, monkeypatch):
    monkeypatch.setattr(settings, "admin_signup_code", "")
    r = admin_signup(client, code="")  # empty never matches, even an empty configured code
    assert r.status_code in (403, 422)
    r = admin_signup(client, code="anything")
    assert r.status_code == 403 and code_of(r) == "admin_signup_disabled" and len(outbox) == 0


def test_admin_signup_never_promotes_an_existing_account(client, db, outbox, admin_code):
    make_user(db, email=ADMIN_EMAIL)  # an ordinary customer already has this email
    r = admin_signup(client)
    assert r.status_code == 409 and code_of(r) == "email_taken"
    assert db.query(User).one().role_name == "user"


def test_normal_signup_can_not_become_admin(client, db, outbox, admin_code):
    r = client.post(f"{API}/register", json={"full_name": "Eve", "email": "eve@example.com", "password": PASSWORD, "role": "admin", "admin_code": ADMIN_CODE})
    assert r.status_code == 202
    assert verify(client, outbox.last_code).json()["role_name"] == "user"


# ---- sign-in ---------------------------------------------------------------------------------
def test_login_needs_password_then_code(client, db, outbox):
    make_user(db)
    r = sign_in(client)
    assert r.status_code == 200 and r.json()["purpose"] == "login"
    assert client.cookies.get("access_token") is None  # nothing granted by the password alone
    assert client.get(f"{API}/me").status_code == 401
    r = verify(client, outbox.last_code)
    assert r.status_code == 200 and client.get(f"{API}/me").status_code == 200


def test_wrong_password_and_unknown_email_look_the_same(client, db, outbox):
    make_user(db)
    a = sign_in(client, password="Wrong1234")
    b = sign_in(client, email="nobody@example.com")
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json() and code_of(a) == "invalid_credentials"
    assert len(outbox) == 0


def test_email_is_case_insensitive(client, db, outbox):
    make_user(db)
    assert sign_in(client, email=EMAIL.upper()).status_code == 200


def test_admin_signs_in_the_same_way_and_reaches_admin_api(client, db, outbox):
    make_user(db, email=ADMIN_EMAIL, role="admin")
    assert client.get("/api/v1/admin/me").status_code == 401
    sign_in(client, email=ADMIN_EMAIL)
    assert client.get("/api/v1/admin/me").status_code == 401  # password alone is not enough
    r = verify(client, outbox.last_code)
    assert r.json()["role_name"] == "admin"
    assert client.get("/api/v1/admin/me").status_code == 200


def test_customer_cannot_reach_admin_api(client, db, outbox):
    register_user(client, outbox)
    assert client.get("/api/v1/admin/me").status_code == 403


def test_deactivated_user_blocked(client, db, outbox):
    make_user(db, is_active=False)
    r = sign_in(client)
    assert r.status_code == 403 and code_of(r) == "deactivated" and len(outbox) == 0


def test_user_deactivated_after_password_step_cannot_finish(client, db, outbox):
    u = make_user(db)
    sign_in(client)
    u.is_active = False
    db.commit()
    assert verify(client, outbox.last_code).status_code == 403


def test_email_failure_returns_503_and_leaves_no_challenge(client, db, outbox):
    make_user(db)
    outbox.fail = True
    r = sign_in(client)
    assert r.status_code == 503
    assert db.query(OtpChallenge).count() == 0 and client.cookies.get("otp_challenge") is None


# ---- code checks -----------------------------------------------------------------------------
def test_verify_requires_a_started_sign_in(client):
    r = verify(client, "123456")
    assert r.status_code == 401 and code_of(r) == "challenge_expired"


def test_wrong_code_is_rejected_and_counts_down(client, db, outbox):
    make_user(db)
    sign_in(client)
    good = outbox.last_code
    bad = "000000" if good != "000000" else "111111"
    r = verify(client, bad)
    assert r.status_code == 400 and code_of(r) == "invalid_code" and f"{settings.otp_max_attempts - 1} attempt" in r.json()["detail"]["message"]
    assert client.cookies.get("access_token") is None
    assert verify(client, good).status_code == 200  # the right code still works afterwards


def test_too_many_wrong_codes_burns_the_code(client, db, outbox):
    make_user(db)
    sign_in(client)
    good = outbox.last_code
    bad = "000000" if good != "000000" else "111111"
    for _ in range(settings.otp_max_attempts - 1):
        assert code_of(verify(client, bad)) == "invalid_code"
    r = verify(client, bad)
    assert r.status_code == 429 and code_of(r) == "too_many_attempts"
    assert code_of(verify(client, good)) == "challenge_expired"  # even the right code is now useless


def test_code_expires(client, db, outbox):
    make_user(db)
    sign_in(client)
    expire_code(db)
    r = verify(client, outbox.last_code)
    assert r.status_code == 400 and code_of(r) == "code_expired"
    assert client.cookies.get("access_token") is None


def test_expired_code_can_be_replaced_by_resend(client, db, outbox):
    make_user(db)
    sign_in(client)
    expire_code(db)
    age_last_send(db, 60)
    assert resend(client).status_code == 200
    assert verify(client, outbox.last_code).status_code == 200


def test_code_is_single_use(client, db, outbox):
    make_user(db)
    sign_in(client)
    code = outbox.last_code
    assert verify(client, code).status_code == 200
    client.cookies.clear()
    assert verify(client, code).status_code == 401  # no challenge any more
    assert db.query(OtpChallenge).one().used_at is not None


def test_code_is_not_stored_in_plain_text(client, db, outbox):
    make_user(db)
    sign_in(client)
    row = db.query(OtpChallenge).one()
    assert outbox.last_code not in (row.code_hash, row.pending_password_hash or "")


def test_non_numeric_code_rejected(client, db, outbox):
    make_user(db)
    sign_in(client)
    assert verify(client, "abcdef").status_code == 422


def test_challenge_expires_overall(client, db, outbox):
    make_user(db)
    sign_in(client)
    db.query(OtpChallenge).update({"expires_at": utcnow() - timedelta(seconds=1)})
    db.commit()
    assert code_of(verify(client, outbox.last_code)) == "challenge_expired"


def test_starting_again_voids_the_previous_code(client, db, outbox):
    make_user(db)
    sign_in(client)
    first = outbox.last_code
    sign_in(client)
    second = outbox.last_code
    assert first != second
    old_cookie_client = client  # the cookie now points at the newest challenge
    r = verify(old_cookie_client, first)
    assert r.status_code == 400  # the old code no longer matches the new challenge
    assert verify(client, second).status_code == 200


def test_signup_email_taken_during_verification(client, db, outbox):
    signup(client)
    make_user(db)  # someone else claims the address before the code is entered
    r = verify(client, outbox.last_code)
    assert r.status_code == 409 and code_of(r) == "email_taken"
    assert db.query(User).count() == 1


# ---- resend ----------------------------------------------------------------------------------
def test_resend_has_a_cooldown(client, db, outbox):
    make_user(db)
    sign_in(client)
    r = resend(client)
    assert r.status_code == 429 and code_of(r) == "resend_wait" and "Retry-After" in r.headers
    assert len(outbox) == 1


def test_resend_sends_a_new_code_and_resets_attempts(client, db, outbox):
    make_user(db)
    sign_in(client)
    first = outbox.last_code
    bad = "000000" if first != "000000" else "111111"
    verify(client, bad)
    age_last_send(db, settings.otp_resend_cooldown_seconds + 1)
    r = resend(client)
    assert r.status_code == 200 and r.json()["resends_left"] == settings.otp_max_resends - 1 and r.json()["resend_in"] > 0
    assert len(outbox) == 2
    assert db.query(OtpChallenge).one().attempts == 0
    if outbox.last_code != first:
        assert verify(client, first).status_code == 400  # the replaced code is dead
    assert verify(client, outbox.last_code).status_code == 200


def test_resend_is_capped(client, db, outbox):
    make_user(db)
    sign_in(client)
    for _ in range(settings.otp_max_resends):
        age_last_send(db, 60)
        assert resend(client).status_code == 200
    age_last_send(db, 60)
    r = resend(client)
    assert r.status_code == 429 and code_of(r) == "resend_limit"


def test_resend_failure_keeps_the_old_code(client, db, outbox):
    make_user(db)
    sign_in(client)
    first = outbox.last_code
    age_last_send(db, 60)
    outbox.fail = True
    assert resend(client).status_code == 503
    outbox.fail = False
    assert verify(client, first).status_code == 200


def test_resend_requires_a_started_sign_in(client):
    assert code_of(resend(client)) == "challenge_expired"


# ---- lockout ---------------------------------------------------------------------------------
def test_lockout_after_repeated_wrong_passwords(client, db, outbox):
    make_user(db)
    for _ in range(settings.max_failed_attempts - 1):
        assert code_of(sign_in(client, password="Wrong1234")) == "invalid_credentials"
    r = sign_in(client, password="Wrong1234")
    assert r.status_code == 423 and code_of(r) == "locked"
    r = sign_in(client)  # even the right password is refused while locked
    assert r.status_code == 423 and len(outbox) == 0


def test_lockout_expires_and_success_resets_counter(client, db, outbox):
    u = make_user(db)
    for _ in range(settings.max_failed_attempts):
        sign_in(client, password="Wrong1234")
    u.locked_until = utcnow() - timedelta(seconds=1)
    db.commit()
    sign_in(client)
    assert verify(client, outbox.last_code).status_code == 200
    db.refresh(u)
    assert u.failed_attempts == 0 and u.locked_until is None


def test_burning_a_code_counts_towards_lockout(client, db, outbox):
    u = make_user(db)
    sign_in(client)
    bad = "000000" if outbox.last_code != "000000" else "111111"
    for _ in range(settings.otp_max_attempts):
        verify(client, bad)
    db.refresh(u)
    assert u.failed_attempts == 1


# ---- sessions --------------------------------------------------------------------------------
def test_bearer_access_token(client, db, outbox):
    register_user(client, outbox)
    token = client.cookies.get("access_token")
    client.cookies.clear()
    assert client.get(f"{API}/me").status_code == 401
    assert client.get(f"{API}/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200


# ---- refresh tokens --------------------------------------------------------------------------
def test_refresh_rotates_and_issues_new_access(client, db, outbox):
    register_user(client, outbox)
    old = client.cookies.get("refresh_token")
    r = client.post("/api/v1/auth/refresh")
    assert r.status_code == 200
    assert client.cookies.get("refresh_token") != old
    rows = db.query(RefreshToken).order_by(RefreshToken.id).all()
    assert len(rows) == 2 and rows[0].revoked_at is not None and rows[0].replaced_by == rows[1].jti


def test_refresh_without_cookie(client):
    assert client.post("/api/v1/auth/refresh").status_code == 401


def test_refresh_token_reuse_revokes_all_sessions(client, db, outbox):
    register_user(client, outbox)
    stolen = client.cookies.get("refresh_token")
    client.post("/api/v1/auth/refresh")  # legitimate rotation: `stolen` is now spent
    old = db.query(RefreshToken).order_by(RefreshToken.id).first()
    old.revoked_at = utcnow() - timedelta(seconds=settings.refresh_reuse_grace_seconds + 60)  # outside the grace window
    db.commit()
    set_refresh(client, stolen)
    assert client.post("/api/v1/auth/refresh").status_code == 401  # replay detected...
    assert db.query(RefreshToken).filter(RefreshToken.revoked_at.is_(None)).count() == 0  # ...every session ended


def test_two_tabs_refreshing_at_once_is_tolerated(client, db, outbox):
    register_user(client, outbox)
    first = client.cookies.get("refresh_token")
    client.post("/api/v1/auth/refresh")
    set_refresh(client, first)  # the second tab still holds the old one
    assert client.post("/api/v1/auth/refresh").status_code == 401  # rejected, but not treated as theft
    assert db.query(RefreshToken).filter(RefreshToken.revoked_at.is_(None)).count() == 1  # newest session survives


def test_expired_refresh_token_rejected(client, db, outbox):
    register_user(client, outbox)
    db.query(RefreshToken).update({"expires_at": utcnow() - timedelta(days=1)})
    db.commit()
    assert client.post("/api/v1/auth/refresh").status_code == 401


def test_logout_revokes_refresh_token(client, db, outbox):
    register_user(client, outbox)
    saved = client.cookies.get("refresh_token")
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401
    set_refresh(client, saved)  # replaying the old cookie must not resurrect the session
    assert client.post("/api/v1/auth/refresh").status_code == 401


# ---- rate limiting ---------------------------------------------------------------------------
def test_rate_limit_returns_429(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_rate_limit_per_minute", 3)
    codes = [sign_in(client).status_code for _ in range(5)]
    assert codes[:3] == [401, 401, 401] and codes[3:] == [429, 429]


def test_dead_refresh_token_clears_the_session_cookies(client):
    import jwt as pyjwt
    from app.core.config import settings
    old = pyjwt.encode({"sub": "5", "jti": "x", "typ": "refresh", "exp": 4102444800}, settings.secret_key, algorithm="HS256")  # pre-UUID token
    set_refresh(client, old)
    r = client.post("/api/v1/auth/refresh")
    assert r.status_code == 401
    cleared = " ".join(r.headers.get_list("set-cookie"))
    assert "refresh_token=" in cleared and "access_token=" in cleared and "Max-Age=0" in cleared  # browser drops them: no retry loop
