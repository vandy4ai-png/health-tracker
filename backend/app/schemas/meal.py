import datetime as dt
import re
import unicodedata
from typing import Literal

from pydantic import BaseModel, Field, ValidationInfo, field_validator

from app.schemas.validators import Day, number, one_of
from app.services.foods import FOODS_BY_ID

# The page repeats the meal limits in frontend/src/utils/validation.js.
MealType = Literal["breakfast", "lunch", "dinner", "snack"]

class MealRequest(BaseModel):
    """A listed food (food_id, quantity) or another food (name, calories)."""

    # food_id is declared first, so the other validators can see it. Defaults are
    # validated too, so that a missing value gets its message.
    food_id: str | None = Field(None, validate_default=True)
    meal_type: MealType = Field(None, validate_default=True)
    quantity: float | None = Field(None, validate_default=True)
    name: str | None = Field(None, validate_default=True)
    calories: int | None = Field(None, validate_default=True)

    @field_validator("food_id", mode="before")
    @classmethod
    def check_food(cls, value: object) -> object:
        # Whether a "custom-<n>" food is the user's own is checked by the service.
        if value is not None and not (
            isinstance(value, str)
            and (value in FOODS_BY_ID or re.fullmatch(r"custom-[0-9]{1,18}", value))
        ):
            raise ValueError("Select a food")
        return value

    @field_validator("meal_type", mode="before")
    @classmethod
    def check_meal_type(cls, value: object) -> object:
        return one_of(value, ("breakfast", "lunch", "dinner", "snack"), "Select a meal")

    # In the three validators below, a food_id that failed is absent from
    # info.data. Only its own error is reported then.

    @field_validator("quantity", mode="before")
    @classmethod
    def check_quantity(cls, value: object, info: ValidationInfo) -> float | None:
        if info.data.get("food_id") is None:
            return None
        message = "Enter servings from 0.25 to 20"
        quantity = number(value, message)
        if not 0.25 <= quantity <= 20:  # also rejects NaN
            raise ValueError(message)
        return quantity

    @field_validator("name", mode="before")
    @classmethod
    def check_name(cls, value: object, info: ValidationInfo) -> str | None:
        if "food_id" not in info.data or info.data["food_id"] is not None:
            return None
        return _text(value, 100, "Enter a food name of up to 100 characters")

    @field_validator("calories", mode="before")
    @classmethod
    def check_calories(cls, value: object, info: ValidationInfo) -> int | None:
        if "food_id" not in info.data or info.data["food_id"] is not None:
            return None
        return _calories(value)


class MealCreateRequest(MealRequest):
    date: Day = Field(None, validate_default=True)


def _text(value: object, limit: int, message: str) -> str:
    text = " ".join(value.split()) if isinstance(value, str) else ""
    # JSON can carry half of a surrogate pair (category Cs), which cannot be saved.
    if not 1 <= len(text) <= limit or any(unicodedata.category(char) == "Cs" for char in text):
        raise ValueError(message)
    return text


def _calories(value: object) -> int:
    message = "Enter calories from 1 to 5000"
    calories = number(value, message)
    if not (1 <= calories <= 5000 and calories.is_integer()):
        raise ValueError(message)
    return int(calories)


class FoodCreateRequest(BaseModel):
    """A food to keep in the user's list; calories are per serving."""

    name: str = Field(None, validate_default=True)
    serving: str = Field(None, validate_default=True)
    calories: int = Field(None, validate_default=True)

    @field_validator("name", mode="before")
    @classmethod
    def check_name(cls, value: object) -> str:
        return _text(value, 100, "Enter a food name of up to 100 characters")

    @field_validator("serving", mode="before")
    @classmethod
    def check_serving(cls, value: object) -> str:
        return _text(value, 50, "Enter a serving of up to 50 characters")

    @field_validator("calories", mode="before")
    @classmethod
    def check_calories(cls, value: object) -> int:
        return _calories(value)


class FoodSearchResult(BaseModel):
    name: str
    serving: str
    calories: int  # per serving


class FoodResponse(BaseModel):
    id: str
    name: str
    serving: str
    calories: int


class MealResponse(BaseModel):
    id: int
    meal_type: MealType
    food_id: str | None
    name: str
    quantity: float | None
    serving: str | None
    calories: int


class DayResponse(BaseModel):
    date: dt.date
    meals: list[MealResponse]
    total_calories: int
    target_calories: int | None
    remaining_calories: int | None


class MonthDay(BaseModel):
    date: dt.date
    meals: list[MealResponse]
    total_calories: int


class MonthResponse(BaseModel):
    days: list[MonthDay]  # only days with meals, newest first
    total_calories: int
