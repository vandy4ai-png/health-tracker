"""Meal and own-food storage, entry calories and the day and month totals."""
import math
from datetime import date, timedelta
from itertools import groupby

from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from app.models import Meal, User, UserFood
from app.schemas.meal import (
    DayResponse,
    FoodCreateRequest,
    MealCreateRequest,
    MealRequest,
    MealResponse,
    MonthDay,
    MonthResponse,
)
from app.services import profile as profile_service
from app.services.foods import FOODS, FOODS_BY_ID, Food

CUSTOM_PREFIX = "custom-"
CUSTOM_SERVING = "1 serving"
BUILT_IN_NAMES = {food.name.casefold() for food in FOODS}


class MealNotFoundError(Exception):
    pass


class UnknownFoodError(Exception):
    pass


def _custom_food(row: UserFood) -> Food:
    return Food(f"{CUSTOM_PREFIX}{row.id}", row.name, row.serving, row.calories)


def list_foods(db: Session, user: User) -> list[Food]:
    """The built-in foods, then the user's own by name."""
    rows = db.scalars(
        select(UserFood).where(UserFood.user_id == user.id).order_by(UserFood.name_key)
    )
    return [*FOODS, *map(_custom_food, rows)]


def _find_food(db: Session, user: User, food_id: str) -> Food:
    if food_id in FOODS_BY_ID:
        return FOODS_BY_ID[food_id]
    row_id = int(food_id.removeprefix(CUSTOM_PREFIX))
    row = db.scalar(select(UserFood).where(UserFood.id == row_id, UserFood.user_id == user.id))
    if row is None:
        raise UnknownFoodError("Select a food")
    return _custom_food(row)


def _save_food(db: Session, user: User, name: str, serving: str, calories: int) -> None:
    values = {"name": name, "serving": serving, "calories": calories}
    db.execute(
        insert(UserFood)
        .values(user_id=user.id, name_key=name.casefold(), **values)
        .on_conflict_do_update(index_elements=["user_id", "name_key"], set_=values)
    )


def _remember_food(db: Session, user: User, name: str, calories: int) -> None:
    """Add a typed food to the user's list, or update it if the name is there."""
    if name.casefold() in BUILT_IN_NAMES:
        return
    _save_food(db, user, name, CUSTOM_SERVING, calories)


def add_food(db: Session, user: User, data: FoodCreateRequest) -> Food:
    """Keep a food picked from a search, even one that shares a built-in food's name."""
    _save_food(db, user, data.name, data.serving, data.calories)
    db.commit()
    row = db.scalar(
        select(UserFood).where(UserFood.user_id == user.id, UserFood.name_key == data.name.casefold())
    )
    return _custom_food(row)


def _target_calories(db: Session, user: User) -> int | None:
    try:
        profile = profile_service.get_profile(db, user)
    except profile_service.ProfileNotFoundError:
        return None
    targets = profile_service.describe(profile).targets
    return targets.calories if targets else None


def get_day(db: Session, user: User, day: date) -> DayResponse:
    meals = db.scalars(
        select(Meal).where(Meal.user_id == user.id, Meal.eaten_on == day).order_by(Meal.id)
    ).all()
    total = sum(meal.calories for meal in meals)
    target = _target_calories(db, user)
    return DayResponse(
        date=day,
        meals=[MealResponse.model_validate(meal, from_attributes=True) for meal in meals],
        total_calories=total,
        target_calories=target,
        remaining_calories=None if target is None else target - total,
    )


def get_month(db: Session, user: User, day: date) -> MonthResponse:
    """Every meal in the calendar month that contains `day`."""
    first = day.replace(day=1)
    next_month = (first + timedelta(days=31)).replace(day=1)
    meals = db.scalars(
        select(Meal)
        .where(Meal.user_id == user.id, Meal.eaten_on >= first, Meal.eaten_on < next_month)
        .order_by(Meal.eaten_on.desc(), Meal.id)
    ).all()
    days = []
    for eaten_on, group in groupby(meals, key=lambda meal: meal.eaten_on):
        entries = list(group)
        days.append(
            MonthDay(
                date=eaten_on,
                meals=[MealResponse.model_validate(m, from_attributes=True) for m in entries],
                total_calories=sum(m.calories for m in entries),
            )
        )
    return MonthResponse(days=days, total_calories=sum(meal.calories for meal in meals))


def _fill(db: Session, user: User, meal: Meal, data: MealRequest) -> None:
    """Set every food column, so that an edit leaves nothing from the old food."""
    meal.meal_type = data.meal_type
    meal.food_id = data.food_id
    if data.food_id is None:
        meal.name = data.name
        meal.quantity = None
        meal.serving = None
        meal.calories = data.calories
    else:
        food = _find_food(db, user, data.food_id)
        meal.name = food.name
        meal.quantity = data.quantity
        meal.serving = food.serving
        meal.calories = math.floor(data.quantity * food.calories + 0.5)  # halves up


def _find(db: Session, user: User, meal_id: int) -> Meal:
    meal = db.scalar(select(Meal).where(Meal.id == meal_id, Meal.user_id == user.id))
    if meal is None:
        raise MealNotFoundError("Meal not found")
    return meal


def add_meal(db: Session, user: User, data: MealCreateRequest) -> DayResponse:
    meal = Meal(user_id=user.id, eaten_on=data.date)
    _fill(db, user, meal, data)
    db.add(meal)
    if data.food_id is None:
        _remember_food(db, user, data.name, data.calories)
    db.commit()
    return get_day(db, user, data.date)


def update_meal(db: Session, user: User, meal_id: int, data: MealRequest) -> DayResponse:
    meal = _find(db, user, meal_id)
    # Changing only the meal of an old entry must not put its old calories back
    # in the food list.
    new_food = data.food_id is None and (
        meal.food_id is not None or (meal.name, meal.calories) != (data.name, data.calories)
    )
    _fill(db, user, meal, data)
    if new_food:
        _remember_food(db, user, data.name, data.calories)
    db.commit()
    return get_day(db, user, meal.eaten_on)


def delete_meal(db: Session, user: User, meal_id: int) -> DayResponse:
    meal = _find(db, user, meal_id)
    day = meal.eaten_on
    db.delete(meal)
    db.commit()
    return get_day(db, user, day)
