from datetime import date, datetime

from sqlalchemy import ForeignKey, Index, String, UniqueConstraint, func, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class DailySteps(Base):
    """The step count of a user for one of their calendar dates."""

    __tablename__ = "daily_steps"
    __table_args__ = (UniqueConstraint("user_id", "done_on"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    done_on: Mapped[date]
    steps: Mapped[int]


class Workout(Base):
    """One workout done by a user on one of their calendar dates."""

    __tablename__ = "workouts"
    __table_args__ = (Index("ix_workouts_user_id_done_on", "user_id", "done_on"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    done_on: Mapped[date]
    workout_type: Mapped[str] = mapped_column(String(50))
    minutes: Mapped[int]
    # Empty if none was entered and there was no profile weight to estimate from.
    calories_burnt: Mapped[int | None]
    calories_estimated: Mapped[bool] = mapped_column(server_default=true())
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
