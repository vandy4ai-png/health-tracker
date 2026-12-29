"""Profile storage and the BMI, goal and daily target calculations."""
import math

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Profile, User
from app.schemas.profile import (
    WEIGHT_RANGES,
    GoalRequest,
    ProfileRequest,
    ProfileResponse,
    Targets,
)

CM_PER_INCH = 2.54
KG_PER_UNIT = {"kg": 1.0, "lb": 0.45359237}

MIN_HEALTHY_BMI = 18.5
SUGGESTED_BMI = 22
MIN_WEIGHT_KG = 30

# direction: (calorie change, steps per day, workout minutes per day)
PLANS = {"lose": (-500, 10000, 45), "maintain": (0, 8000, 30), "gain": (300, 7000, 30)}
BMR_GENDER_OFFSET = {"male": 5, "female": -161, "other": -78}
MIN_CALORIES = {"male": 1500, "female": 1200, "other": 1200}


class ProfileNotFoundError(Exception):
    pass


class GoalTooLowError(Exception):
    pass


def _weight_at_bmi(bmi: float, height_cm: float) -> float:
    return bmi * (height_cm / 100) ** 2


def _min_goal(height_cm: float, unit: str) -> float:
    """Lowest goal accepted, in the given unit, rounded up to one decimal."""
    healthy = _weight_at_bmi(MIN_HEALTHY_BMI, height_cm) / KG_PER_UNIT[unit]
    # The small subtraction stops float noise from rounding an exact value up.
    return max(math.ceil(healthy * 10 - 1e-9) / 10, WEIGHT_RANGES[unit][0])


def _category(bmi: float) -> str:
    if bmi < MIN_HEALTHY_BMI:
        return "Underweight"
    if bmi < 25:
        return "Healthy weight"
    if bmi < 30:
        return "Overweight"
    return "Obese"


# Walking burns about 0.0005 kcal per step for each kg of body weight (350 kcal
# for 10,000 steps at 70 kg). A rough figure; strides vary.
STEP_KCAL_PER_KG = 0.0005
# The target's workout minutes are counted as moderate exercise (MET 5.0, the
# same as strength training in services/activities.py).
TARGET_WORKOUT_MET = 5.0


def _targets(profile: Profile) -> Targets | None:
    if profile.goal_weight_kg is None:
        return None
    change = round(profile.goal_weight_kg - profile.weight_kg, 2)
    direction = "lose" if change < -0.5 else "gain" if change > 0.5 else "maintain"
    calorie_change, steps, workout_minutes = PLANS[direction]
    bmr = (
        10 * profile.weight_kg
        + 6.25 * profile.height_cm
        - 5 * profile.age
        + BMR_GENDER_OFFSET[profile.gender]
    )
    calories = max(bmr * 1.2 + calorie_change, MIN_CALORIES[profile.gender])
    return Targets(
        direction=direction,
        calories=math.floor(calories / 10 + 0.5) * 10,
        steps=steps,
        workout_minutes=workout_minutes,
        calories_to_burn=math.floor(
            (steps * STEP_KCAL_PER_KG + workout_minutes * TARGET_WORKOUT_MET / 60)
            * profile.weight_kg
            / 10
            + 0.5
        )
        * 10,
    )


def describe(profile: Profile) -> ProfileResponse:
    """The stored profile in the user's units, with the calculated values."""
    kg_per_unit = KG_PER_UNIT[profile.weight_unit]
    bmi = round(profile.weight_kg / (profile.height_cm / 100) ** 2, 1)
    category = _category(bmi)
    suggested_kg = (
        profile.weight_kg
        if category == "Healthy weight"
        else _weight_at_bmi(SUGGESTED_BMI, profile.height_cm)
    )
    minimum = _min_goal(profile.height_cm, profile.weight_unit)
    height = profile.height_cm / (CM_PER_INCH if profile.height_unit == "in" else 1)
    goal = profile.goal_weight_kg
    return ProfileResponse(
        height=round(height, 1),
        height_unit=profile.height_unit,
        height_cm=profile.height_cm,
        weight=round(profile.weight_kg / kg_per_unit, 1),
        weight_unit=profile.weight_unit,
        age=profile.age,
        gender=profile.gender,
        bmi=bmi,
        bmi_category=category,
        suggested_weight=max(round(suggested_kg / kg_per_unit, 1), minimum),
        min_goal_weight=minimum,
        goal_weight=None if goal is None else round(goal / kg_per_unit, 1),
        targets=_targets(profile),
    )


def get_profile(db: Session, user: User) -> Profile:
    profile = db.scalar(select(Profile).where(Profile.user_id == user.id))
    if profile is None:
        raise ProfileNotFoundError("Profile not set up")
    return profile


def save_details(db: Session, user: User, data: ProfileRequest) -> Profile:
    try:
        return _write_details(db, user.id, data)
    except IntegrityError:  # two first saves at once: the row exists now
        db.rollback()
        return _write_details(db, user.id, data)


def _write_details(db: Session, user_id: int, data: ProfileRequest) -> Profile:
    profile = db.scalar(select(Profile).where(Profile.user_id == user_id))
    if profile is None:
        profile = Profile(user_id=user_id)
        db.add(profile)
    height_cm = data.height * (CM_PER_INCH if data.height_unit == "in" else 1)
    profile.height_cm = round(height_cm, 2)
    profile.height_unit = data.height_unit
    profile.weight_kg = round(data.weight * KG_PER_UNIT[data.weight_unit], 2)
    profile.weight_unit = data.weight_unit
    profile.age = data.age
    profile.gender = data.gender

    # A goal that is no longer healthy for the new height is dropped.
    lowest = max(_weight_at_bmi(MIN_HEALTHY_BMI, profile.height_cm) - 0.05, MIN_WEIGHT_KG)
    if profile.goal_weight_kg is not None and profile.goal_weight_kg < lowest:
        profile.goal_weight_kg = None
    db.commit()
    return profile


def save_goal(db: Session, user: User, data: GoalRequest) -> Profile:
    profile = get_profile(db, user)
    minimum = _min_goal(profile.height_cm, data.weight_unit)
    if data.goal_weight < minimum:
        raise GoalTooLowError(
            f"Goal weight must be at least {minimum:g} {data.weight_unit} for your height"
        )
    profile.goal_weight_kg = round(data.goal_weight * KG_PER_UNIT[data.weight_unit], 2)
    db.commit()
    return profile
