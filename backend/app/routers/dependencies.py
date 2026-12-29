from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import get_db
from app.models import User
from app.services import auth as auth_service


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Add this dependency to any endpoint that requires a logged-in user."""
    token = request.cookies.get(settings.session_cookie_name)
    user = auth_service.get_session_user(db, token) if token else None
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not logged in")
    return user
