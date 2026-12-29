import datetime as dt

from pydantic import BaseModel, Field, field_validator

from app.schemas.validators import Day, number, one_of
from app.services.activities import BY_ID

# The page repeats these limits in frontend/src/utils/validation.js. A workout
# type is the id of a basic type or of a searchable activity.


def _whole_number(value: object, low: int, high: int, message: str) -> int:
    result = number(value, message)
    if not (low <= result <= high and result.is_integer()):  # also rejects NaN
        raise ValueError(message)
    return int(result)


# Defaults are validated too, so that a missing value gets its message.


class StepsRequest(BaseModel):
    date: Day = Field(None, validate_default=True)
    steps: int = Field(None, validate_default=True)

    @field_validator("steps", mode="before")
    @classmethod
    def check_steps(cls, value: object) -> int:
        return _whole_number(value, 0, 100_000, "Enter steps from 0 to 100000")


class WorkoutRequest(BaseModel):
    workout_type: str = Field(None, validate_default=True)
    minutes: int = Field(None, validate_default=True)
    calories_burnt: int | None = None  # left empty to have it estimated

    @field_validator("workout_type", mode="before")
    @classmethod
    def check_type(cls, value: object) -> object:
        return one_of(value, tuple(BY_ID), "Select a workout")

    @field_validator("minutes", mode="before")
    @classmethod
    def check_minutes(cls, value: object) -> int:
        return _whole_number(value, 1, 600, "Enter minutes from 1 to 600")

    @field_validator("calories_burnt", mode="before")
    @classmethod
    def check_calories(cls, value: object) -> int | None:
        if value is None or value == "":
            return None
        message = "Enter calories burnt from 1 to 5000, or leave it empty"
        return _whole_number(value, 1, 5000, message)


class WorkoutCreateRequest(WorkoutRequest):
    date: Day = Field(None, validate_default=True)


class WorkoutResponse(BaseModel):
    id: int
    workout_type: str
    name: str
    minutes: int
    calories_burnt: int | None
    calories_estimated: bool


class ActivityOption(BaseModel):
    id: str
    name: str


class ActivitySearchResult(ActivityOption):
    calories_per_hour: float | None  # None without a profile weight


class ActivityDayResponse(BaseModel):
    date: dt.date
    steps: int
    workouts: list[WorkoutResponse]
    total_workout_minutes: int
    total_calories_burnt: int  # workouts only
    steps_calories_burnt: int | None  # estimated from the weight; None without a profile
    all_calories_burnt: int  # workouts plus steps
    # For the form's preview. None without a profile weight.
    # Keys are the basic types and the activities in `activities`.
    calories_per_hour: dict[str, float] | None
    calories_per_step: float | None  # for the steps preview; None without a profile
    activities: list[ActivityOption]  # searched ones the user has logged
    target_steps: int | None
    target_workout_minutes: int | None
    target_calories_burnt: int | None
    remaining_calories_burnt: int | None  # can be negative once reached
    remaining_steps: int | None
    remaining_workout_minutes: int | None


class ActivityMonthDay(BaseModel):
    date: dt.date
    steps: int
    workouts: list[WorkoutResponse]
    total_workout_minutes: int
    total_calories_burnt: int  # workouts only
    steps_calories_burnt: int | None
    all_calories_burnt: int


class ActivityMonthResponse(BaseModel):
    days: list[ActivityMonthDay]  # only days with activity, newest first
