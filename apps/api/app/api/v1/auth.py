import hmac
import math
import uuid
from datetime import timedelta
from typing import Optional

import jwt
from fastapi.responses import JSONResponse
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.security import (
    as_aware,
    create_access_token,
    create_challenge_token,
    create_refresh_token,
    decode_challenge_token,
    decode_refresh_token,
    generate_otp,
    hash_otp,
    hash_password,
    utcnow,
    verify_password,
)
from app.db.session import get_db
from app.models import OtpChallenge, RefreshToken, Role, User
from app.models.user import ROLE_ADMIN, ROLE_USER
from app.schemas.user import (
    AdminRegisterIn,
    ChallengeOut,
    ForgotPasswordIn,
    LoginIn,
    MessageOut,
    OtpVerifyIn,
    RegisterIn,
    ResetPasswordIn,
    UserOut,
)
from app.services.mailer import send_otp_email
from app.services.rate_limit import rate_limit

router = APIRouter(prefix="/auth", tags=["auth"])

BAD_CREDENTIALS = "Incorrect email or password."


# ---- session helpers ---------------------------------------------------------------------------
def _set_cookie(response: Response, name: str, value: str, max_age: int) -> None:
    response.set_cookie(
        name, value, max_age=max_age, httponly=True, samesite="lax", secure=settings.cookie_secure, path="/"
    )


def _issue_session(response: Response, db: Session, user: User, request: Request) -> None:
    """Mint our own access + refresh JWTs. The refresh token is tracked in the DB so it can be rotated/revoked."""
    jti = uuid.uuid4().hex
    refresh, expires_at = create_refresh_token(user.id, jti)
    db.add(
        RefreshToken(
            user_id=user.id,
            jti=jti,
            expires_at=expires_at,
            user_agent=(request.headers.get("user-agent") or "")[:255],
        )
    )
    db.commit()
    _set_cookie(response, settings.access_cookie_name, create_access_token(user.id, user.role_name), settings.access_token_expire_minutes * 60)
    _set_cookie(response, settings.refresh_cookie_name, refresh, settings.refresh_token_expire_days * 86400)


def _clear_session(response: Response) -> None:
    response.delete_cookie(settings.access_cookie_name, path="/")
    response.delete_cookie(settings.refresh_cookie_name, path="/")


def _revoke_all(db: Session, user_id: uuid.UUID) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    db.commit()


def _fail(status: int, code: str, message: str, headers: Optional[dict] = None) -> HTTPException:
    """Errors the UI needs to tell apart carry a machine-readable `code` next to the message."""
    return HTTPException(status, detail={"code": code, "message": message}, headers=headers)


# ---- lockout ---------------------------------------------------------------------------------
def _check_not_locked(user: User) -> None:
    if user.locked_until and as_aware(user.locked_until) > utcnow():
        minutes = max(1, int((as_aware(user.locked_until) - utcnow()).total_seconds() // 60) + 1)
        raise _fail(423, "locked", f"Too many failed attempts. This account is locked for about {minutes} more minute(s).")


def _register_failure(db: Session, user: User) -> None:
    """Count a failed password / code; lock the account once the limit is reached."""
    user.failed_attempts = (user.failed_attempts or 0) + 1
    if user.failed_attempts >= settings.max_failed_attempts:
        user.locked_until = utcnow() + timedelta(minutes=settings.lockout_minutes)
        user.failed_attempts = 0
    db.commit()


# ---- one-time code challenges ----------------------------------------------------------------
def _challenge_out(ch: OtpChallenge) -> ChallengeOut:
    now = utcnow()
    resend_in = settings.otp_resend_cooldown_seconds - (now - as_aware(ch.last_sent_at)).total_seconds()
    return ChallengeOut(
        email=ch.email,
        purpose=ch.purpose,
        expires_in=max(0, int((as_aware(ch.code_expires_at) - now).total_seconds())),
        resend_in=max(0, math.ceil(resend_in)),
        resends_left=max(0, settings.otp_max_resends - ch.resends),
    )


def _email_code(db: Session, to: str, code: str, purpose: str) -> None:
    try:
        send_otp_email(to, code, purpose)
    except HTTPException:
        db.rollback()  # no code went out, so don't keep a challenge that claims one did
        raise


def _open_challenge(
    db: Session, response: Response, purpose: str, email: str, user: Optional[User] = None,
    name: Optional[str] = None, password_hash: Optional[str] = None, role: Optional[str] = None, send: bool = True,
) -> ChallengeOut:
    """Start a fresh challenge for this email (any earlier one is voided), email the code, set the cookie."""
    now = utcnow()
    db.execute(update(OtpChallenge).where(OtpChallenge.email == email, OtpChallenge.used_at.is_(None)).values(used_at=now))
    jti, code = uuid.uuid4().hex, generate_otp()
    token, expires_at = create_challenge_token(jti)
    ch = OtpChallenge(
        jti=jti, purpose=purpose, email=email, user_id=user.id if user else None, pending_name=name,
        pending_password_hash=password_hash, pending_role=role, code_hash=hash_otp(jti, code),
        code_expires_at=now + timedelta(minutes=settings.otp_expiry_minutes), expires_at=expires_at, last_sent_at=now,
    )
    db.add(ch)
    db.flush()
    if send:
        _email_code(db, email, code, purpose)
    db.commit()
    _set_cookie(response, settings.challenge_cookie_name, token, settings.challenge_minutes * 60)
    return _challenge_out(ch)


def _current_challenge(request: Request, db: Session) -> OtpChallenge:
    expired = _fail(401, "challenge_expired", "Your sign-in session expired. Please start again.")
    raw = request.cookies.get(settings.challenge_cookie_name)
    if not raw:
        raise expired
    try:
        jti = decode_challenge_token(raw)
    except (jwt.PyJWTError, KeyError, ValueError):
        raise expired
    ch = db.scalar(select(OtpChallenge).where(OtpChallenge.jti == jti))
    if ch is None or ch.used_at is not None or as_aware(ch.expires_at) <= utcnow():
        raise expired
    return ch


def _consume_code(db: Session, ch: OtpChallenge, code: str, user: Optional[User]) -> None:
    """Check an emailed code and use it up (single use, attempt-limited). Raises the matching error otherwise."""
    now = utcnow()
    if as_aware(ch.code_expires_at) <= now:
        raise _fail(400, "code_expired", "This code has expired. Request a new one.")

    ch.attempts += 1
    if not hmac.compare_digest(hash_otp(ch.jti, code), ch.code_hash):
        left = settings.otp_max_attempts - ch.attempts
        if left <= 0:  # burn the code so it can't be guessed further
            ch.used_at = now
            db.commit()
            if user:
                _register_failure(db, user)
                _check_not_locked(user)
            raise _fail(429, "too_many_attempts", "Too many incorrect codes. Please start again.")
        db.commit()
        raise _fail(400, "invalid_code", f"That code is incorrect. {left} attempt(s) left.")

    # single use, even under concurrent requests
    claimed = db.execute(update(OtpChallenge).where(OtpChallenge.id == ch.id, OtpChallenge.used_at.is_(None)).values(used_at=now))
    if claimed.rowcount == 0:
        db.rollback()
        raise _fail(401, "challenge_expired", "Your sign-in session expired. Please start again.")


# ---- endpoints ---------------------------------------------------------------------------------
@router.post("/register", response_model=ChallengeOut, status_code=202, dependencies=[Depends(rate_limit)])
def register(data: RegisterIn, response: Response, db: Session = Depends(get_db)):
    """Sign-up step 1: validate the details and email a code. The account is created only once the code is verified."""
    email = data.email.lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise _fail(409, "email_taken", "An account with this email already exists. Please sign in.")
    return _open_challenge(db, response, "register", email, name=data.full_name.strip(), password_hash=hash_password(data.password))


@router.post("/admin/register", response_model=ChallengeOut, status_code=202, dependencies=[Depends(rate_limit)])
def register_admin(data: AdminRegisterIn, response: Response, db: Session = Depends(get_db)):
    """Create an admin account. Needs the server's ADMIN_SIGNUP_CODE, and the email is still verified with a code."""
    if not settings.admin_signup_code:
        raise _fail(403, "admin_signup_disabled", "Admin sign-up is turned off on this server.")
    if not hmac.compare_digest(data.admin_code.encode(), settings.admin_signup_code.encode()):
        raise _fail(403, "bad_admin_code", "That admin code is incorrect.")
    email = data.email.lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):  # never promote an existing account
        raise _fail(409, "email_taken", "An account with this email already exists. Please sign in.")
    return _open_challenge(
        db, response, "register", email, name=data.full_name.strip(),
        password_hash=hash_password(data.password), role=ROLE_ADMIN,
    )


@router.post("/login", response_model=ChallengeOut, dependencies=[Depends(rate_limit)])
def login(data: LoginIn, response: Response, db: Session = Depends(get_db)):
    """Sign-in step 1 (admins and customers): check email + password, then email a one-time code. No session yet."""
    email = data.email.lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user:
        _check_not_locked(user)
    if not verify_password(data.password, user.hashed_password if user else None):
        if user:
            _register_failure(db, user)
            _check_not_locked(user)  # this failure may have just locked the account
        raise _fail(401, "invalid_credentials", BAD_CREDENTIALS)
    if not user.is_active:
        raise _fail(403, "deactivated", "This account has been deactivated.")
    return _open_challenge(db, response, "login", email, user=user)


@router.post("/otp/verify", response_model=UserOut, dependencies=[Depends(rate_limit)])
def verify_otp(data: OtpVerifyIn, request: Request, response: Response, db: Session = Depends(get_db)):
    """Step 2: check the emailed code on the server. Only now is a session issued."""
    ch = _current_challenge(request, db)
    if ch.purpose not in ("login", "register"):  # e.g. a password-reset code can't be used to sign in
        raise _fail(401, "challenge_expired", "Your sign-in session expired. Please start again.")
    user = db.get(User, ch.user_id) if ch.user_id else None
    if ch.purpose == "login":
        if not user or not user.is_active:
            raise _fail(403, "deactivated", "This account has been deactivated.")
        _check_not_locked(user)
    _consume_code(db, ch, data.code, user)

    if ch.purpose == "register":
        if db.scalar(select(User).where(func.lower(User.email) == ch.email)):
            db.commit()
            raise _fail(409, "email_taken", "An account with this email already exists. Please sign in.")
        role = db.scalar(select(Role).where(Role.name == (ch.pending_role or ROLE_USER)))
        user = User(email=ch.email, full_name=ch.pending_name, hashed_password=ch.pending_password_hash, role_id=role.id)
        db.add(user)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise _fail(409, "email_taken", "An account with this email already exists. Please sign in.")
    user.failed_attempts, user.locked_until = 0, None
    db.commit()
    db.refresh(user)
    _issue_session(response, db, user, request)
    response.delete_cookie(settings.challenge_cookie_name, path="/")
    return user


@router.post("/otp/resend", response_model=ChallengeOut, dependencies=[Depends(rate_limit)])
def resend_otp(request: Request, response: Response, db: Session = Depends(get_db)):
    """Email a new code for the sign-in in progress (limited by a cooldown and a per-attempt maximum)."""
    ch = _current_challenge(request, db)
    now = utcnow()
    if ch.resends >= settings.otp_max_resends:
        raise _fail(429, "resend_limit", "You've requested too many codes. Please start again.")
    wait = settings.otp_resend_cooldown_seconds - (now - as_aware(ch.last_sent_at)).total_seconds()
    if wait > 0:
        raise _fail(429, "resend_wait", f"Please wait {math.ceil(wait)}s before requesting another code.", {"Retry-After": str(math.ceil(wait))})
    code = generate_otp()
    ch.code_hash = hash_otp(ch.jti, code)
    ch.code_expires_at = now + timedelta(minutes=settings.otp_expiry_minutes)
    ch.attempts, ch.resends, ch.last_sent_at = 0, ch.resends + 1, now
    _email_code(db, ch.email, code, ch.purpose)
    db.commit()
    return _challenge_out(ch)


@router.post("/password/forgot", response_model=ChallengeOut, status_code=202, dependencies=[Depends(rate_limit)])
def forgot_password(data: ForgotPasswordIn, response: Response, db: Session = Depends(get_db)):
    """Password reset step 1: email a code. The answer is identical whether or not the email has an account."""
    email = data.email.lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user and user.is_active:
        return _open_challenge(db, response, "reset", email, user=user)
    # Unknown or deactivated: look the same from outside (same shape, cookie, timing). No email goes out, so no code works.
    return _open_challenge(db, response, "reset", email, send=False)


@router.post("/password/reset", response_model=MessageOut, dependencies=[Depends(rate_limit)])
def reset_password(data: ResetPasswordIn, request: Request, response: Response, db: Session = Depends(get_db)):
    """Password reset step 2: check the emailed code, set the new password, and sign every device out."""
    ch = _current_challenge(request, db)
    if ch.purpose != "reset":
        raise _fail(401, "challenge_expired", "Your reset session expired. Please start again.")
    user = db.get(User, ch.user_id) if ch.user_id else None
    _consume_code(db, ch, data.code, user)
    if not user or not user.is_active:  # only reachable for an account with no real code; keep the answer generic
        raise _fail(400, "invalid_code", "That code is incorrect.")
    user.hashed_password = hash_password(data.new_password)
    user.failed_attempts, user.locked_until = 0, None  # proving the mailbox also clears a lockout
    db.commit()
    _revoke_all(db, user.id)
    _clear_session(response)
    response.delete_cookie(settings.challenge_cookie_name, path="/")
    return MessageOut(message="Your password has been changed. Please sign in.")


def _session_ended(detail: str) -> JSONResponse:
    """401 that also clears both session cookies. (Cookies set on the injected `response` are lost when an
    HTTPException is raised, so a dead session would otherwise be retried on every request.)"""
    res = JSONResponse({"detail": detail}, status_code=401)
    _clear_session(res)
    return res


@router.post("/refresh", response_model=UserOut, dependencies=[Depends(rate_limit)])
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    """Rotate the refresh token and issue a new access token. A reused (already rotated) token revokes the session."""
    raw = request.cookies.get(settings.refresh_cookie_name)
    if not raw:
        raise HTTPException(401, "No refresh token")
    try:
        user_id, jti = decode_refresh_token(raw)
    except (jwt.PyJWTError, KeyError, ValueError):
        return _session_ended("Invalid or expired session")

    row = db.scalar(select(RefreshToken).where(RefreshToken.jti == jti, RefreshToken.user_id == user_id))
    if row is None:
        return _session_ended("Invalid or expired session")
    now = utcnow()
    if row.revoked_at is not None:
        recently_rotated = row.replaced_by and now - as_aware(row.revoked_at) <= timedelta(seconds=settings.refresh_reuse_grace_seconds)
        if not recently_rotated:  # replay of an old token: assume theft, end every session of this user
            _revoke_all(db, user_id)
        return _session_ended("Invalid or expired session")
    if as_aware(row.expires_at) <= now:
        return _session_ended("Invalid or expired session")

    user = db.get(User, user_id)
    if not user or not user.is_active:
        return _session_ended("Account not found or deactivated")

    new_jti = uuid.uuid4().hex
    row.revoked_at, row.replaced_by = now, new_jti
    refresh_token, expires_at = create_refresh_token(user.id, new_jti)
    db.add(RefreshToken(user_id=user.id, jti=new_jti, expires_at=expires_at, user_agent=row.user_agent))
    db.commit()
    _set_cookie(response, settings.access_cookie_name, create_access_token(user.id, user.role_name), settings.access_token_expire_minutes * 60)
    _set_cookie(response, settings.refresh_cookie_name, refresh_token, settings.refresh_token_expire_days * 86400)
    return user


@router.post("/logout", response_model=MessageOut)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get(settings.refresh_cookie_name)
    if raw:
        try:
            _, jti = decode_refresh_token(raw)
            db.execute(update(RefreshToken).where(RefreshToken.jti == jti, RefreshToken.revoked_at.is_(None)).values(revoked_at=utcnow()))
            db.commit()
        except (jwt.PyJWTError, KeyError, ValueError):
            pass
    _clear_session(response)
    return MessageOut(message="Logged out")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user
