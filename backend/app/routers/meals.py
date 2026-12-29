from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models import User
from app.routers.dependencies import get_current_user
from app.schemas.meal import (
    DayResponse,
    FoodCreateRequest,
    FoodResponse,
    FoodSearchResult,
    MealCreateRequest,
    MealRequest,
    MonthResponse,
)
from app.schemas.validators import Day
from app.services import food_search
from app.services import meals as meals_service

router = APIRouter(prefix="/meals", tags=["meals"])

# Larger numbers do not fit in SQLite.
MealId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _unknown_food(error: Exception) -> HTTPException:
    # Same shape as a validation error, so the page shows it under the field.
    detail = [{"type": "value_error", "loc": ["body", "food_id"], "msg": str(error)}]
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail)


@router.get("/foods", response_model=list[FoodResponse])
def list_foods(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict]:
    return [food._asdict() for food in meals_service.list_foods(db, user)]


@router.get("/foods/search", response_model=list[FoodSearchResult])
def search_foods(
    q: Annotated[str, Query(min_length=2, max_length=100)],
    user: User = Depends(get_current_user),
) -> list[dict]:
    try:
        return food_search.search(q)
    except food_search.FoodSearchError as error:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(error)) from error


@router.post("/foods", response_model=FoodResponse, status_code=status.HTTP_201_CREATED)
def add_food(
    data: FoodCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return meals_service.add_food(db, user, data)._asdict()


@router.get("/month", response_model=MonthResponse)
def read_month(
    date: Annotated[Day, Query()],
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MonthResponse:
    return meals_service.get_month(db, user, date)


@router.get("", response_model=DayResponse)
def read_day(
    date: Annotated[Day, Query()],
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DayResponse:
    return meals_service.get_day(db, user, date)


@router.post("", response_model=DayResponse, status_code=status.HTTP_201_CREATED)
def add_meal(
    data: MealCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DayResponse:
    try:
        return meals_service.add_meal(db, user, data)
    except meals_service.UnknownFoodError as error:
        raise _unknown_food(error) from error


@router.put("/{meal_id}", response_model=DayResponse)
def update_meal(
    meal_id: MealId,
    data: MealRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DayResponse:
    try:
        return meals_service.update_meal(db, user, meal_id, data)
    except meals_service.MealNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
    except meals_service.UnknownFoodError as error:
        raise _unknown_food(error) from error


@router.delete("/{meal_id}", response_model=DayResponse)
def delete_meal(
    meal_id: MealId,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DayResponse:
    try:
        return meals_service.delete_meal(db, user, meal_id)
    except meals_service.MealNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
