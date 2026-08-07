from fastapi import APIRouter, Depends, Query, Response, status

from src.api.deps import RateLimitInfo, enforce_pixel_rate_limit, get_current_user, get_pixel_service, require_role
from src.models.user import User
from src.schemas.pixel import PixelAreaDelete, PixelCreate, PixelDeleteResult, PixelOut
from src.services.pixel_service import PixelService

router = APIRouter(prefix="/pixels", tags=["pixels"])


@router.post("", response_model=PixelOut, status_code=status.HTTP_201_CREATED)
async def place_pixel(
    payload: PixelCreate,
    response: Response,
    user: User = Depends(get_current_user),
    rate: RateLimitInfo = Depends(enforce_pixel_rate_limit),
    service: PixelService = Depends(get_pixel_service),
) -> PixelOut:
    if rate.remaining is not None:
        response.headers["X-RateLimit-Remaining"] = str(rate.remaining)
    return await service.place_pixel(payload, placed_by=user.username)


@router.delete("/area", response_model=PixelDeleteResult)
async def erase_pixel_area(
    payload: PixelAreaDelete,
    _: User = Depends(require_role("admin")),
    service: PixelService = Depends(get_pixel_service),
) -> PixelDeleteResult:
    return await service.erase_area(payload)


@router.get("/recent", response_model=list[PixelOut])
async def get_recent_pixels(
    limit: int = Query(default=100, ge=1, le=500),
    service: PixelService = Depends(get_pixel_service),
) -> list[PixelOut]:
    return await service.get_recent(limit=limit)


@router.get("/canvas", response_model=list[PixelOut])
async def get_canvas_pixels(service: PixelService = Depends(get_pixel_service)) -> list[PixelOut]:
    return await service.get_canvas()
