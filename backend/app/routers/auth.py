from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import get_db
from app.models import User
from app.routers.dependencies import get_current_user
from app.schemas.auth import LoginRequest, SignupRequest, UserResponse
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _log_in(db: Session, request: Request, response: Response, user: User) -> None:
    # Replace any session this browser already had.
    old_token = request.cookies.get(settings.session_cookie_name)
    if old_token:
        auth_service.end_session(db, old_token)
    response.set_cookie(
        settings.session_cookie_name,
        auth_service.start_session(db, user),
        max_age=settings.session_days * 24 * 60 * 60,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


@router.post("/signup", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def signup(
    data: SignupRequest, request: Request, response: Response, db: Session = Depends(get_db)
) -> User:
    try:
        user = auth_service.create_user(db, data)
    except auth_service.DuplicateAccountError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from error
    _log_in(db, request, response, user)
    return user


@router.post("/login", response_model=UserResponse)
def login(
    data: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)
) -> User:
    user = auth_service.authenticate(db, data.identifier, data.password)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect login details")
    _log_in(db, request, response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> None:
    token = request.cookies.get(settings.session_cookie_name)
    if token:
        auth_service.end_session(db, token)
    response.delete_cookie(
        settings.session_cookie_name,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)) -> User:
    return user
