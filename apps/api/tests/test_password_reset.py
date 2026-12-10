from datetime import timedelta

from app.core.config import settings
from app.core.security import hash_password, utcnow, verify_password
from app.models import OtpChallenge, RefreshToken, Role, User

EMAIL = "bob@example.com"
OLD = "Sup3rsecret"
NEW = "Brandn3wpass"
API = "/api/v1/auth"


def make_user(db, email=EMAIL, password=OLD, role="user", **kw):
    r = db.query(Role).filter_by(name=role).one()
    u = User(email=email, full_name="Bob", hashed_password=hash_password(password), role_id=r.id, **kw)
    db.add(u)
    db.commit()
    return u


def forgot(client, email=EMAIL):
    return client.post(f"{API}/password/forgot", json={"email": email})


def reset(client, code, password=NEW):
    return client.post(f"{API}/password/reset", json={"code": code, "new_password": password})


def sign_in(client, password):
    return client.post(f"{API}/login", json={"email": EMAIL, "password": password})


def code_of(r):
    return r.json()["detail"]["code"]


def test_reset_changes_the_password(client, db, outbox):
    make_user(db)
    r = forgot(client)
    assert r.status_code == 202 and r.json()["purpose"] == "reset" and r.json()["email"] == EMAIL
    assert outbox[-1][0] == EMAIL and outbox[-1][2] == "reset"
    assert reset(client, outbox.last_code).status_code == 200
    db.expire_all()
    assert verify_password(NEW, db.query(User).one().hashed_password)
    assert sign_in(client, OLD).status_code == 401
    assert sign_in(client, NEW).status_code == 200  # still needs the sign-in code afterwards


def test_reset_signs_out_every_device_and_clears_lockout(client, db, outbox):
    u = make_user(db, failed_attempts=3, locked_until=utcnow() + timedelta(minutes=10))
    db.add(RefreshToken(user_id=u.id, jti="abc", expires_at=utcnow() + timedelta(days=1)))
    db.commit()
    forgot(client)
    assert reset(client, outbox.last_code).status_code == 200
    db.expire_all()
    u = db.query(User).one()
    assert u.locked_until is None and u.failed_attempts == 0
    assert db.query(RefreshToken).one().revoked_at is not None


def test_unknown_email_looks_identical_and_sends_nothing(client, db, outbox):
    known = make_user(db)
    a = forgot(client, "nobody@example.com")
    assert a.status_code == 202 and a.json()["purpose"] == "reset" and a.json()["email"] == "nobody@example.com"
    assert set(a.json()) == set(forgot(client).json())
    assert len(outbox) == 1 and outbox[0][0] == EMAIL  # only the real account got an email
    # and no code can be guessed into a reset for the unknown address
    client.cookies.clear()
    forgot(client, "nobody@example.com")
    r = reset(client, "123456")
    assert r.status_code == 400 and code_of(r) == "invalid_code"
    assert db.get(User, known.id).hashed_password  # untouched


def test_deactivated_account_gets_no_email(client, db, outbox):
    make_user(db, is_active=False)
    assert forgot(client).status_code == 202
    assert len(outbox) == 0


def test_wrong_code_counts_down_then_burns(client, db, outbox):
    make_user(db)
    forgot(client)
    r = reset(client, "000000" if outbox.last_code != "000000" else "111111")
    assert r.status_code == 400 and code_of(r) == "invalid_code"
    for _ in range(settings.otp_max_attempts - 2):
        reset(client, "000000" if outbox.last_code != "000000" else "111111")
    last = reset(client, "000000" if outbox.last_code != "000000" else "111111")
    assert last.status_code == 429 and code_of(last) == "too_many_attempts"
    assert reset(client, outbox.last_code).status_code == 401  # burned


def test_code_is_single_use_and_expires(client, db, outbox):
    make_user(db)
    forgot(client)
    code = outbox.last_code
    assert reset(client, code).status_code == 200
    assert reset(client, code, "An0therpass1").status_code == 401
    forgot(client)
    db.query(OtpChallenge).update({"code_expires_at": utcnow() - timedelta(seconds=1)})
    db.commit()
    r = reset(client, outbox.last_code)
    assert r.status_code == 400 and code_of(r) == "code_expired"


def test_weak_new_password_is_rejected_without_using_the_code(client, db, outbox):
    make_user(db)
    forgot(client)
    assert reset(client, outbox.last_code, "short1").status_code == 422
    assert reset(client, outbox.last_code, "nodigitshere").status_code == 422
    assert reset(client, outbox.last_code).status_code == 200


def test_reset_needs_a_started_reset(client, db, outbox):
    make_user(db)
    assert reset(client, "123456").status_code == 401


def test_reset_code_cannot_sign_you_in(client, db, outbox):
    make_user(db)
    forgot(client)
    r = client.post(f"{API}/otp/verify", json={"code": outbox.last_code})
    assert r.status_code == 401
    assert client.get(f"{API}/me").status_code == 401


def test_login_code_cannot_reset_a_password(client, db, outbox):
    make_user(db)
    assert sign_in(client, OLD).status_code == 200
    assert reset(client, outbox.last_code).status_code == 401
    db.expire_all()
    assert verify_password(OLD, db.query(User).one().hashed_password)


def test_resend_works_for_reset(client, db, outbox):
    make_user(db)
    forgot(client)
    db.query(OtpChallenge).update({"last_sent_at": utcnow() - timedelta(seconds=60)})
    db.commit()
    assert client.post(f"{API}/otp/resend").status_code == 200
    assert len(outbox) == 2 and outbox[-1][2] == "reset"
    assert reset(client, outbox.last_code).status_code == 200


def test_email_failure_returns_503(client, db, outbox):
    make_user(db)
    outbox.fail = True
    assert forgot(client).status_code == 503
    assert db.query(OtpChallenge).count() == 0
