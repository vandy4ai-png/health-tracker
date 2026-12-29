from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class UserFood(Base):
    """A food a user typed in or picked from a search, kept in that user's food list."""

    __tablename__ = "user_foods"
    __table_args__ = (UniqueConstraint("user_id", "name_key", name="uq_user_foods_user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(100))
    name_key: Mapped[str] = mapped_column(String(100))  # casefolded, to match names
    serving: Mapped[str] = mapped_column(String(50), server_default="1 serving")
    calories: Mapped[int]  # per serving
