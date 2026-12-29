from datetime import datetime

from sqlalchemy import ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class Profile(Base):
    """Body details and goal of one user. Weights and height are stored metric."""

    __tablename__ = "profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    height_cm: Mapped[float]
    height_unit: Mapped[str] = mapped_column(String(2))  # unit the user chose
    weight_kg: Mapped[float]
    weight_unit: Mapped[str] = mapped_column(String(2))
    age: Mapped[int]
    gender: Mapped[str] = mapped_column(String(10))
    goal_weight_kg: Mapped[float | None]
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
