from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models import User
from app.routers.dependencies import get_current_user
from app.schemas.activity import (
    ActivityDayResponse,
    ActivityMonthResponse,
    ActivitySearchResult,
    StepsRequest,
    WorkoutCreateRequest,
    WorkoutRequest,
)
from app.schemas.validators import Day
from app.services import activity as activity_service

router = APIRouter(prefix="/activity", tags=["activity"])

# Larger numbers do not fit in SQLite.
WorkoutId = Annotated[int, Path(ge=1, le=2**63 - 1)]


@router.get("/types/search", response_model=list[ActivitySearchResult])
def search_activities(
    q: Annotated[str, Query(min_length=2, max_length=100)],
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ActivitySearchResult]:
    return activity_service.search_activities(db, user, q)


@router.get("/month", response_model=ActivityMonthResponse)
def read_month(
    date: Annotated[Day, Query()],
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActivityMonthResponse:
    return activity_service.get_month(db, user, date)


@router.get("", response_model=ActivityDayResponse)
def read_day(
    date: Annotated[Day, Query()],
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActivityDayResponse:
    return activity_service.get_day(db, user, date)


@router.put("/steps", response_model=ActivityDayResponse)
def set_steps(
    data: StepsRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActivityDayResponse:
    return activity_service.set_steps(db, user, data)


@router.post(
    "/workouts", response_model=ActivityDayResponse, status_code=status.HTTP_201_CREATED
)
def add_workout(
    data: WorkoutCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActivityDayResponse:
    return activity_service.add_workout(db, user, data)


@router.put("/workouts/{workout_id}", response_model=ActivityDayResponse)
def update_workout(
    workout_id: WorkoutId,
    data: WorkoutRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActivityDayResponse:
    try:
        return activity_service.update_workout(db, user, workout_id, data)
    except activity_service.WorkoutNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error


@router.delete("/workouts/{workout_id}", response_model=ActivityDayResponse)
def delete_workout(
    workout_id: WorkoutId,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActivityDayResponse:
    try:
        return activity_service.delete_workout(db, user, workout_id)
    except activity_service.WorkoutNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
