import json

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from src.repositories.pixel_repository import PixelRepository
from src.schemas.pixel import PixelAreaDelete, PixelCreate, PixelDeleteResult, PixelOut


class PixelService:
    RECENT_PIXELS_KEY = "pixels:recent"

    def __init__(self, session: AsyncSession, redis: Redis) -> None:
        self._repo = PixelRepository(session)
        self._redis = redis

    async def place_pixel(self, payload: PixelCreate, placed_by: str) -> PixelOut:
        pixel = await self._repo.create(payload, placed_by=placed_by)
        pixel_out = PixelOut.model_validate(pixel)
        await self._redis.lpush(self.RECENT_PIXELS_KEY, pixel_out.model_dump_json())
        await self._redis.ltrim(self.RECENT_PIXELS_KEY, 0, 99)
        return pixel_out

    async def get_recent(self, limit: int = 100) -> list[PixelOut]:
        cached_items = await self._redis.lrange(self.RECENT_PIXELS_KEY, 0, limit - 1)
        if cached_items:
            return [PixelOut.model_validate(json.loads(item)) for item in cached_items]
        recent = await self._repo.list_recent(limit=limit)
        recent_items = [PixelOut.model_validate(item) for item in recent]
        if recent_items:
            await self._redis.delete(self.RECENT_PIXELS_KEY)
            for item in reversed(recent_items):
                await self._redis.lpush(self.RECENT_PIXELS_KEY, item.model_dump_json())
        return recent_items

    async def get_canvas(self) -> list[PixelOut]:
        return [PixelOut.model_validate(item) for item in await self._repo.list_canvas()]

    async def erase_area(self, payload: PixelAreaDelete) -> PixelDeleteResult:
        x1, x2 = sorted((payload.x1, payload.x2))
        y1, y2 = sorted((payload.y1, payload.y2))
        erased_cells, deleted_records = await self._repo.delete_area(x1, y1, x2, y2)
        await self._redis.delete(self.RECENT_PIXELS_KEY)
        return PixelDeleteResult(erased_cells=erased_cells, deleted_records=deleted_records)
