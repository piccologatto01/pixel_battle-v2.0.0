from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, HTTPException, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import Settings, get_settings
from src.core.security import decode_access_token
from src.db.postgres import get_db_session
from src.db.redis import get_redis
from src.models.user import User
from src.repositories.user_repository import UserRepository
from src.services.auth_service import AuthService
from src.services.pixel_service import PixelService

bearer_scheme = HTTPBearer(auto_error=False)


async def get_auth_service(session: AsyncSession = Depends(get_db_session)) -> AuthService:
    return AuthService(session)


async def get_pixel_service(
    session: AsyncSession = Depends(get_db_session),
    redis: Redis = Depends(get_redis),
) -> PixelService:
    return PixelService(session=session, redis=redis)


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    session: AsyncSession = Depends(get_db_session),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Требуется авторизация",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not credentials:
        raise unauthorized
    try:
        user_id = decode_access_token(credentials.credentials)
    except ValueError:
        raise unauthorized
    user = await UserRepository(session).get_by_id(user_id)
    if not user or not user.is_active:
        raise unauthorized
    return user


def require_role(*roles: str):
    async def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Недостаточно прав")
        return user
    return dependency


@dataclass
class RateLimitInfo:
    limit: int
    remaining: int | None
    reset_after: int


RATE_LIMIT_SCRIPT = """
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('TTL', KEYS[1])
return {current, ttl}
"""


async def enforce_pixel_rate_limit(
    response: Response,
    user: User = Depends(get_current_user),
    redis: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
) -> RateLimitInfo:
    if user.role == "admin":
        response.headers["X-RateLimit-Limit"] = "unlimited"
        response.headers["X-RateLimit-Remaining"] = "unlimited"
        response.headers["X-RateLimit-Reset"] = "0"
        return RateLimitInfo(0, None, 0)

    key = f"rate:pixel:{user.id}"
    current, ttl = await redis.eval(RATE_LIMIT_SCRIPT, 1, key, settings.pixel_rate_window_seconds)
    remaining = max(0, settings.pixel_rate_limit - int(current))
    response.headers["X-RateLimit-Limit"] = str(settings.pixel_rate_limit)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    response.headers["X-RateLimit-Reset"] = str(ttl)
    if int(current) > settings.pixel_rate_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Слишком быстро. Попробуй снова через {ttl} сек.",
            headers={"Retry-After": str(ttl)},
        )
    return RateLimitInfo(settings.pixel_rate_limit, remaining, int(ttl))
