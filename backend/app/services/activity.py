"""Step and workout storage, calories burnt and the day and month totals."""
import math
from datetime import date, timedelta

from sqlalchemy import delete, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from app.models import DailySteps, User, Workout
from app.schemas.activity import (
    ActivityDayResponse,
    ActivityMonthDay,
    ActivityMonthResponse,
    ActivityOption,
    ActivitySearchResult,
    StepsRequest,
    WorkoutCreateRequest,
    WorkoutRequest,
    WorkoutResponse,
)
from app.schemas.profile import Targets
from app.services import activities
from app.services import profile as profile_service


class WorkoutNotFoundError(Exception):
    pass


def _targets(db: Session, user: User) -> Targets | None:
    try:
        profile = profile_service.get_profile(db, user)
    except profile_service.ProfileNotFoundError:
        return None
    return profile_service.describe(profile).targets


def _name(workout_type: str) -> str:
    activity = activities.BY_ID.get(workout_type)
    return activity.name if activity else workout_type


def _responses(workouts: list[Workout]) -> list[WorkoutResponse]:
    return [
        WorkoutResponse(
            id=w.id,
            workout_type=w.workout_type,
            name=_name(w.workout_type),
            minutes=w.minutes,
            calories_burnt=w.calories_burnt,
            calories_estimated=w.calories_estimated,
        )
        for w in workouts
    ]


STEP_KCAL_PER_KG = profile_service.STEP_KCAL_PER_KG


def _steps_calories(steps: int, weight_kg: float | None) -> int | None:
    """Calories burnt by walking `steps`; None without a profile weight."""
    if weight_kg is None:
        return None
    return math.floor(steps * STEP_KCAL_PER_KG * weight_kg + 0.5)  # halves up


def _total_calories(workouts: list[Workout]) -> int:
    return sum(workout.calories_burnt or 0 for workout in workouts)


def _weight(db: Session, user: User) -> float | None:
    try:
        return profile_service.get_profile(db, user).weight_kg
    except profile_service.ProfileNotFoundError:
        return None


def _calories_per_hour(db: Session, user: User, types: list[str]) -> dict[str, float] | None:
    weight_kg = _weight(db, user)
    if weight_kg is None:
        return None
    return {t: activities.BY_ID[t].met * weight_kg for t in types if t in activities.BY_ID}


def _logged_activities(db: Session, user: User) -> list[ActivityOption]:
    """The searched activities the user has logged on any day, by name."""
    basic = {activity.id for activity in activities.BASIC}
    types = db.scalars(select(Workout.workout_type).where(Workout.user_id == user.id).distinct())
    options = [ActivityOption(id=t, name=_name(t)) for t in types if t not in basic]
    return sorted(options, key=lambda option: option.name)


def search_activities(db: Session, user: User, query: str) -> list[ActivitySearchResult]:
    weight_kg = _weight(db, user)
    return [
        ActivitySearchResult(
            id=activity.id,
            name=activity.name,
            calories_per_hour=None if weight_kg is None else activity.met * weight_kg,
        )
        for activity in activities.search(query)
    ]


def get_day(db: Session, user: User, day: date) -> ActivityDayResponse:
    steps = (
        db.scalar(
            select(DailySteps.steps).where(
                DailySteps.user_id == user.id, DailySteps.done_on == day
            )
        )
        or 0
    )
    workouts = db.scalars(
        select(Workout)
        .where(Workout.user_id == user.id, Workout.done_on == day)
        .order_by(Workout.id)
    ).all()
    total = sum(workout.minutes for workout in workouts)
    targets = _targets(db, user)
    logged = _logged_activities(db, user)
    types = [activity.id for activity in (*activities.BASIC, *logged)]
    weight_kg = _weight(db, user)
    steps_calories = _steps_calories(steps, weight_kg)
    workout_calories = _total_calories(workouts)
    return ActivityDayResponse(
        date=day,
        steps=steps,
        workouts=_responses(workouts),
        total_workout_minutes=total,
        total_calories_burnt=workout_calories,
        steps_calories_burnt=steps_calories,
        all_calories_burnt=workout_calories + (steps_calories or 0),
        calories_per_hour=_calories_per_hour(db, user, types),
        calories_per_step=None if weight_kg is None else STEP_KCAL_PER_KG * weight_kg,
        activities=logged,
        target_steps=targets.steps if targets else None,
        target_workout_minutes=targets.workout_minutes if targets else None,
        target_calories_burnt=targets.calories_to_burn if targets else None,
        remaining_calories_burnt=(
            targets.calories_to_burn - workout_calories - (steps_calories or 0)
            if targets
            else None
        ),
        remaining_steps=targets.steps - steps if targets else None,
        remaining_workout_minutes=targets.workout_minutes - total if targets else None,
    )


def get_month(db: Session, user: User, day: date) -> ActivityMonthResponse:
    """Every day with steps or workouts in the calendar month that contains `day`."""
    first = day.replace(day=1)
    next_month = (first + timedelta(days=31)).replace(day=1)
    steps = dict(
        db.execute(
            select(DailySteps.done_on, DailySteps.steps).where(
                DailySteps.user_id == user.id,
                DailySteps.done_on >= first,
                DailySteps.done_on < next_month,
            )
        ).all()
    )
    workouts: dict[date, list[Workout]] = {}
    for workout in db.scalars(
        select(Workout)
        .where(
            Workout.user_id == user.id,
            Workout.done_on >= first,
            Workout.done_on < next_month,
        )
        .order_by(Workout.id)
    ):
        workouts.setdefault(workout.done_on, []).append(workout)
    weight_kg = _weight(db, user)
    days = []
    for done_on in sorted(steps.keys() | workouts.keys(), reverse=True):
        day_workouts = workouts.get(done_on, [])
        steps_calories = _steps_calories(steps.get(done_on, 0), weight_kg)
        workout_calories = _total_calories(day_workouts)
        days.append(
            ActivityMonthDay(
                date=done_on,
                steps=steps.get(done_on, 0),
                workouts=_responses(day_workouts),
                total_workout_minutes=sum(w.minutes for w in day_workouts),
                total_calories_burnt=workout_calories,
                steps_calories_burnt=steps_calories,
                all_calories_burnt=workout_calories + (steps_calories or 0),
            )
        )
    return ActivityMonthResponse(days=days)


def set_steps(db: Session, user: User, data: StepsRequest) -> ActivityDayResponse:
    """Replace the day's step count. Zero removes it."""
    if data.steps == 0:
        db.execute(
            delete(DailySteps).where(
                DailySteps.user_id == user.id, DailySteps.done_on == data.date
            )
        )
    else:
        db.execute(
            insert(DailySteps)
            .values(user_id=user.id, done_on=data.date, steps=data.steps)
            .on_conflict_do_update(
                index_elements=["user_id", "done_on"], set_={"steps": data.steps}
            )
        )
    db.commit()
    return get_day(db, user, data.date)


def _find(db: Session, user: User, workout_id: int) -> Workout:
    workout = db.scalar(
        select(Workout).where(Workout.id == workout_id, Workout.user_id == user.id)
    )
    if workout is None:
        raise WorkoutNotFoundError("Workout not found")
    return workout


def _estimate(db: Session, user: User, workout_type: str, minutes: int) -> int | None:
    rates = _calories_per_hour(db, user, [workout_type])
    if rates is None:
        return None
    # The page's preview does the same sum; change them together.
    return math.floor(rates[workout_type] * minutes / 60 + 0.5)  # halves up


def _fill(db: Session, user: User, workout: Workout, data: WorkoutRequest) -> None:
    """Set the entered calories, or else an estimate from the current weight."""
    workout.workout_type = data.workout_type
    workout.minutes = data.minutes
    workout.calories_estimated = data.calories_burnt is None
    workout.calories_burnt = (
        _estimate(db, user, data.workout_type, data.minutes)
        if data.calories_burnt is None
        else data.calories_burnt
    )


def add_workout(db: Session, user: User, data: WorkoutCreateRequest) -> ActivityDayResponse:
    workout = Workout(user_id=user.id, done_on=data.date)
    _fill(db, user, workout, data)
    db.add(workout)
    db.commit()
    return get_day(db, user, data.date)


def update_workout(
    db: Session, user: User, workout_id: int, data: WorkoutRequest
) -> ActivityDayResponse:
    workout = _find(db, user, workout_id)
    _fill(db, user, workout, data)
    db.commit()
    return get_day(db, user, workout.done_on)


def delete_workout(db: Session, user: User, workout_id: int) -> ActivityDayResponse:
    workout = _find(db, user, workout_id)
    day = workout.done_on
    db.delete(workout)
    db.commit()
    return get_day(db, user, day)
