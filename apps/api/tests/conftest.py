import json
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.api.v1 import auth as auth_module
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.services.rate_limit import reset_rate_limits
from app.services.seed import seed_roles


MISSING = "00000000-0000-4000-8000-000000000000"  # a well-formed id that matches nothing

# Tests pass model ids (UUID objects) straight into JSON request bodies; send them as the strings the API expects.
_json_default = json.JSONEncoder.default
json.JSONEncoder.default = lambda self, o: str(o) if isinstance(o, uuid.UUID) else _json_default(self, o)


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    seed_roles(session)
    yield session
    session.close()


class Outbox(list):
    """Every email 'sent' during a test: (to, code, purpose). `fail` makes the next sends raise like a dead SMTP server."""

    fail = False

    @property
    def last_code(self) -> str:
        return self[-1][1]


@pytest.fixture(autouse=True)
def outbox(monkeypatch):
    box = Outbox()

    def fake_send(to: str, code: str, purpose: str) -> None:
        if box.fail:
            from fastapi import HTTPException

            raise HTTPException(503, "We couldn't send the verification email. Please try again in a moment.")
        box.append((to, code, purpose))

    monkeypatch.setattr(auth_module, "send_otp_email", fake_send)
    reset_rate_limits()
    return box


@pytest.fixture()
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()
