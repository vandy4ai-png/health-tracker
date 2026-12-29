from typing import Literal

from pydantic import BaseModel, ValidationInfo, field_validator

from app.schemas.validators import number, one_of

HeightUnit = Literal["cm", "in"]
WeightUnit = Literal["kg", "lb"]
Gender = Literal["female", "male", "other"]

HEIGHT_RANGES = {"cm": (100, 250, "cm"), "in": (39.4, 98.4, "inches")}
WEIGHT_RANGES = {"kg": (30, 300, "kg"), "lb": (66.2, 661.3, "lb")}


def _in_range(value: object, limits: tuple, subject: str) -> float:
    low, high, unit = limits
    message = f"Enter {subject} from {low} to {high} {unit}"
    result = number(value, message)
    if not low <= result <= high:  # also rejects NaN
        raise ValueError(message)
    return result


class ProfileRequest(BaseModel):
    # Each unit is declared before its value, so the value's validator can see it.
    height_unit: HeightUnit
    height: float
    weight_unit: WeightUnit
    weight: float
    age: int
    gender: Gender

    @field_validator("height_unit", mode="before")
    @classmethod
    def check_height_unit(cls, value: object) -> object:
        return one_of(value, ("cm", "in"), "Select a height unit")

    @field_validator("weight_unit", mode="before")
    @classmethod
    def check_weight_unit(cls, value: object) -> object:
        return one_of(value, ("kg", "lb"), "Select a weight unit")

    @field_validator("height", mode="before")
    @classmethod
    def check_height(cls, value: object, info: ValidationInfo) -> object:
        unit = info.data.get("height_unit")
        return _in_range(value, HEIGHT_RANGES[unit], "a height") if unit else value

    @field_validator("weight", mode="before")
    @classmethod
    def check_weight(cls, value: object, info: ValidationInfo) -> object:
        unit = info.data.get("weight_unit")
        return _in_range(value, WEIGHT_RANGES[unit], "a weight") if unit else value

    @field_validator("age", mode="before")
    @classmethod
    def check_age(cls, value: object) -> int:
        message = "Enter an age from 18 to 100"
        age = number(value, message)
        if not (18 <= age <= 100 and age.is_integer()):
            raise ValueError(message)
        return int(age)

    @field_validator("gender", mode="before")
    @classmethod
    def check_gender(cls, value: object) -> object:
        return one_of(value, ("female", "male", "other"), "Select a gender")


class GoalRequest(BaseModel):
    weight_unit: WeightUnit
    goal_weight: float

    @field_validator("weight_unit", mode="before")
    @classmethod
    def check_weight_unit(cls, value: object) -> object:
        return one_of(value, ("kg", "lb"), "Select a weight unit")

    @field_validator("goal_weight", mode="before")
    @classmethod
    def check_goal(cls, value: object, info: ValidationInfo) -> object:
        unit = info.data.get("weight_unit")
        return _in_range(value, WEIGHT_RANGES[unit], "a goal weight") if unit else value


class Targets(BaseModel):
    direction: Literal["lose", "maintain", "gain"]
    calories: int
    steps: int
    workout_minutes: int
    calories_to_burn: int  # steps plus workout minutes, to the nearest 10


class ProfileResponse(BaseModel):
    height: float
    height_unit: HeightUnit
    height_cm: float
    weight: float
    weight_unit: WeightUnit
    age: int
    gender: Gender
    bmi: float
    bmi_category: str
    suggested_weight: float
    min_goal_weight: float
    goal_weight: float | None
    targets: Targets | None
