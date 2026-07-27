from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.pixel import Pixel
from src.schemas.pixel import PixelCreate


class PixelRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(self, payload: PixelCreate, placed_by: str) -> Pixel:
        pixel = Pixel(x=payload.x, y=payload.y, color_hex=payload.color_hex, placed_by=placed_by)
        self._session.add(pixel)
        await self._session.commit()
        await self._session.refresh(pixel)
        return pixel

    async def list_recent(self, limit: int = 100) -> list[Pixel]:
        stmt = select(Pixel).order_by(desc(Pixel.placed_at)).limit(limit)
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def list_canvas(self) -> list[Pixel]:
        stmt = select(Pixel).distinct(Pixel.x, Pixel.y).order_by(Pixel.x, Pixel.y, desc(Pixel.placed_at))
        result = await self._session.execute(stmt)
        return list(result.scalars().all())
