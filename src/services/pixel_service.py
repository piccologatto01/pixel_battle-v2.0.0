import json

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from src.repositories.pixel_repository import PixelRepository
from src.schemas.pixel import PixelCreate, PixelOut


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
