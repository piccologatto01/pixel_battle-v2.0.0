from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Integer, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Pixel(Base):
    __tablename__ = "pixels"
    __table_args__ = (
        CheckConstraint("x >= 0", name="pixels_x_non_negative"),
        CheckConstraint("y >= 0", name="pixels_y_non_negative"),
        CheckConstraint("x < 1000", name="pixels_x_max"),
        CheckConstraint("y < 1000", name="pixels_y_max"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    x: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    y: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    color_hex: Mapped[str] = mapped_column(nullable=False)
    placed_by: Mapped[str] = mapped_column(nullable=False)
    placed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
