from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models import User
from app.routers.dependencies import get_current_user
from app.schemas.profile import GoalRequest, ProfileRequest, ProfileResponse
from app.services import profile as profile_service

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=ProfileResponse)
def read_profile(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ProfileResponse:
    try:
        profile = profile_service.get_profile(db, user)
    except profile_service.ProfileNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
    return profile_service.describe(profile)


@router.put("", response_model=ProfileResponse)
def save_profile(
    data: ProfileRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ProfileResponse:
    return profile_service.describe(profile_service.save_details(db, user, data))


@router.put("/goal", response_model=ProfileResponse)
def save_goal(
    data: GoalRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ProfileResponse:
    try:
        profile = profile_service.save_goal(db, user, data)
    except profile_service.ProfileNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
    except profile_service.GoalTooLowError as error:
        # Same shape as a validation error, so the page shows it under the field.
        detail = [{"type": "value_error", "loc": ["body", "goal_weight"], "msg": str(error)}]
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail) from error
    return profile_service.describe(profile)
