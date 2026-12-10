import uuid
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Optional, Tuple

import bcrypt
import jwt

from app.core.config import settings

ALGORITHM = "HS256"


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_aware(dt: datetime) -> datetime:
    """SQLite returns naive datetimes; Postgres returns aware ones. Normalise to UTC-aware."""
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def create_access_token(user_id: uuid.UUID, role: str) -> str:
    exp = utcnow() + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode(
        {"sub": str(user_id), "role": role, "typ": "access", "exp": exp}, settings.secret_key, algorithm=ALGORITHM
    )


def _subject(payload: dict) -> uuid.UUID:
    """Tokens issued before user IDs became UUIDs carry a number here: treat them as invalid, not as a crash."""
    try:
        return uuid.UUID(payload["sub"])
    except (KeyError, ValueError, TypeError, AttributeError):
        raise jwt.InvalidTokenError("bad subject")


def decode_access_token(token: str) -> uuid.UUID:
    payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    if payload.get("typ") != "access":
        raise jwt.InvalidTokenError("wrong token type")
    return _subject(payload)


def create_refresh_token(user_id: uuid.UUID, jti: str) -> Tuple[str, datetime]:
    exp = utcnow() + timedelta(days=settings.refresh_token_expire_days)
    token = jwt.encode(
        {"sub": str(user_id), "jti": jti, "typ": "refresh", "exp": exp}, settings.secret_key, algorithm=ALGORITHM
    )
    return token, exp


def decode_refresh_token(token: str) -> Tuple[uuid.UUID, str]:
    payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    if payload.get("typ") != "refresh":
        raise jwt.InvalidTokenError("wrong token type")
    return _subject(payload), payload["jti"]


def create_challenge_token(jti: str) -> Tuple[str, datetime]:
    exp = utcnow() + timedelta(minutes=settings.challenge_minutes)
    token = jwt.encode({"jti": jti, "typ": "otp_challenge", "exp": exp}, settings.secret_key, algorithm=ALGORITHM)
    return token, exp


def decode_challenge_token(token: str) -> str:
    payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    if payload.get("typ") != "otp_challenge":
        raise jwt.InvalidTokenError("wrong token type")
    return payload["jti"]


# ---- passwords and one-time codes -----------------------------------------------------------------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: Optional[str]) -> bool:
    """Always does one bcrypt check, so an unknown email takes as long as a wrong password."""
    try:
        ok = bcrypt.checkpw(password.encode(), (hashed or _DUMMY_HASH).encode())
    except ValueError:
        return False
    return ok and hashed is not None


def generate_otp() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(settings.otp_length))


def hash_otp(jti: str, code: str) -> str:
    """Keyed hash, bound to the challenge, so a leaked row can't be brute-forced without the server secret."""
    return hmac.new(settings.secret_key.encode(), f"{jti}:{code}".encode(), hashlib.sha256).hexdigest()
