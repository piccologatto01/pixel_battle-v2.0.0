from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_auth_service, get_current_user, require_role
from src.db.postgres import get_db_session
from src.models.user import User
from src.repositories.user_repository import UserRepository
from src.schemas.auth import RoleUpdate, TokenOut, UserLogin, UserOut, UserRegister
from src.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegister, service: AuthService = Depends(get_auth_service)) -> TokenOut:
    return await service.register(payload)


@router.post("/login", response_model=TokenOut)
async def login(payload: UserLogin, service: AuthService = Depends(get_auth_service)) -> TokenOut:
    return await service.login(payload)


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> User:
    return user


@router.get("/users", response_model=list[UserOut])
async def list_users(
    _: User = Depends(require_role("admin")),
    session: AsyncSession = Depends(get_db_session),
) -> list[User]:
    return await UserRepository(session).list_all()


@router.patch("/users/{user_id}/role", response_model=UserOut)
async def update_role(
    user_id: int,
    payload: RoleUpdate,
    admin: User = Depends(require_role("admin")),
    session: AsyncSession = Depends(get_db_session),
) -> User:
    user = await UserRepository(session).get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    if user.id == admin.id and payload.role != "admin":
        raise HTTPException(status_code=400, detail="Нельзя снять свою роль администратора")
    return await UserRepository(session).update_role(user, payload.role)
