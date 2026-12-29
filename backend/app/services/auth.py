from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password, hash_token, new_session_token, verify_password
from app.models import User, UserSession
from app.schemas.auth import SignupRequest, normalize_mobile

# Checked when no account matches, so response time does not reveal which accounts exist.
_DUMMY_HASH = hash_password("no-such-user")


class DuplicateAccountError(Exception):
    pass


def _utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def create_user(db: Session, data: SignupRequest) -> User:
    if db.scalar(select(User.id).where(User.email == data.email)):
        raise DuplicateAccountError("An account with this email already exists")
    if db.scalar(select(User.id).where(User.mobile == data.mobile)):
        raise DuplicateAccountError("An account with this mobile number already exists")

    user = User(
        full_name=data.full_name,
        email=data.email,
        mobile=data.mobile,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as error:  # two signups with the same details at once
        db.rollback()
        raise DuplicateAccountError("An account with these details already exists") from error
    return user


def authenticate(db: Session, identifier: str, password: str) -> User | None:
    identifier = identifier.strip()
    user = db.scalar(
        select(User).where(
            or_(User.email == identifier.lower(), User.mobile == normalize_mobile(identifier))
        )
    )
    if user is None:
        verify_password(password, _DUMMY_HASH)
        return None
    return user if verify_password(password, user.password_hash) else None


def start_session(db: Session, user: User) -> str:
    """Create a session and return the token to place in the cookie."""
    db.execute(delete(UserSession).where(UserSession.expires_at <= _utc_now()))
    token = new_session_token()
    db.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_token(token),
            expires_at=_utc_now() + timedelta(days=settings.session_days),
        )
    )
    db.commit()
    return token


def get_session_user(db: Session, token: str) -> User | None:
    session = db.scalar(
        select(UserSession).where(
            UserSession.token_hash == hash_token(token),
            UserSession.expires_at > _utc_now(),
        )
    )
    return session.user if session else None


def end_session(db: Session, token: str) -> None:
    db.execute(delete(UserSession).where(UserSession.token_hash == hash_token(token)))
    db.commit()
