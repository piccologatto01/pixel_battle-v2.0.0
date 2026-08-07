from datetime import datetime

from pydantic import BaseModel, Field


class PixelCreate(BaseModel):
    x: int = Field(ge=0, lt=1000)
    y: int = Field(ge=0, lt=1000)
    color_hex: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")


class PixelAreaDelete(BaseModel):
    x1: int = Field(ge=0, lt=1000)
    y1: int = Field(ge=0, lt=1000)
    x2: int = Field(ge=0, lt=1000)
    y2: int = Field(ge=0, lt=1000)


class PixelDeleteResult(BaseModel):
    erased_cells: int
    deleted_records: int


class PixelOut(BaseModel):
    id: int
    x: int
    y: int
    color_hex: str
    placed_by: str
    placed_at: datetime

    model_config = {"from_attributes": True}
