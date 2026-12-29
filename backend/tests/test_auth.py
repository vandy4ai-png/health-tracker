import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.db.database import Base, get_db
from app.main import app
from app.models import User, UserSession

SIGNUP = {
    "full_name": "Test User",
    "email": "Test.User@example.com",
    "mobile": "+91 98765-43210",
    "password": "correct-horse",
}


@pytest.fixture
def db_factory():
    """A fresh in-memory database for each test."""
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)

    def override_get_db():
        with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    yield factory
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def client(db_factory):
    return TestClient(app)


def test_signup_logs_user_in_and_stores_no_plain_secrets(client, db_factory):
    response = client.post("/api/auth/signup", json=SIGNUP)

    assert response.status_code == 201
    assert response.json() == {
        "id": 1,
        "full_name": "Test User",
        "email": "test.user@example.com",
        "mobile": "+919876543210",
    }
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").status_code == 200

    with db_factory() as db:
        assert SIGNUP["password"] not in db.scalar(select(User.password_hash))
        token = client.cookies[settings.session_cookie_name]
        assert db.scalar(select(UserSession.token_hash)) != token


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"mobile": "+919999999999"}, "email"),
        ({"email": "other@example.com"}, "mobile"),
    ],
)
def test_signup_rejects_duplicates(client, change, message):
    client.post("/api/auth/signup", json=SIGNUP)

    response = client.post("/api/auth/signup", json={**SIGNUP, **change})

    assert response.status_code == 409
    assert message in response.json()["detail"]


@pytest.mark.parametrize(
    ("field", "value"),
    [("full_name", "  "), ("email", "nope"), ("mobile", "12345"), ("password", "short")],
)
def test_signup_validates_fields(client, field, value):
    response = client.post("/api/auth/signup", json={**SIGNUP, field: value})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", field]


@pytest.mark.parametrize("identifier", ["TEST.user@example.com", "+91 98765 43210"])
def test_login_with_email_or_mobile(client, identifier):
    client.post("/api/auth/signup", json=SIGNUP)
    client.cookies.clear()

    response = client.post(
        "/api/auth/login", json={"identifier": identifier, "password": SIGNUP["password"]}
    )

    assert response.status_code == 200
    assert client.get("/api/auth/me").json()["full_name"] == "Test User"


@pytest.mark.parametrize(
    "credentials",
    [
        {"identifier": "test.user@example.com", "password": "wrong-password"},
        {"identifier": "nobody@example.com", "password": "correct-horse"},
    ],
)
def test_login_rejects_bad_credentials(client, credentials):
    client.post("/api/auth/signup", json=SIGNUP)
    client.cookies.clear()

    response = client.post("/api/auth/login", json=credentials)

    assert response.status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_logout_invalidates_the_session_on_the_server(client):
    client.post("/api/auth/signup", json=SIGNUP)
    token = client.cookies[settings.session_cookie_name]

    assert client.post("/api/auth/logout").status_code == 204

    # Even a copied cookie must stop working.
    client.cookies.set(settings.session_cookie_name, token)
    assert client.get("/api/auth/me").status_code == 401
