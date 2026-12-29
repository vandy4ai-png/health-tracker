from datetime import date, datetime

from sqlalchemy import ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class Meal(Base):
    """One food eaten by a user on one of their calendar dates."""

    __tablename__ = "meals"
    __table_args__ = (Index("ix_meals_user_id_eaten_on", "user_id", "eaten_on"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    eaten_on: Mapped[date]
    meal_type: Mapped[str] = mapped_column(String(10))
    # food_id, quantity and serving are empty for a food the user named.
    food_id: Mapped[str | None] = mapped_column(String(50))
    name: Mapped[str] = mapped_column(String(100))
    quantity: Mapped[float | None]
    serving: Mapped[str | None] = mapped_column(String(50))
    calories: Mapped[int]  # for the whole entry
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
