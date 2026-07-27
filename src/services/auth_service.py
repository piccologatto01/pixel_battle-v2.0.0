from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.security import create_access_token, hash_password, verify_password
from src.repositories.user_repository import UserRepository
from src.schemas.auth import TokenOut, UserLogin, UserOut, UserRegister


class AuthService:
    def __init__(self, session: AsyncSession) -> None:
        self._repo = UserRepository(session)

    async def register(self, payload: UserRegister) -> TokenOut:
        if await self._repo.get_by_username(payload.username):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Это имя уже занято")
        user = await self._repo.create(payload.username, hash_password(payload.password))
        return self._issue_token(user)

    async def login(self, payload: UserLogin) -> TokenOut:
        user = await self._repo.get_by_username(payload.username)
        if not user or not verify_password(payload.password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Неверное имя или пароль")
        if not user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Аккаунт отключён")
        return self._issue_token(user)

    @staticmethod
    def _issue_token(user) -> TokenOut:
        token, expires_in = create_access_token(user.id, user.role)
        return TokenOut(access_token=token, expires_in=expires_in, user=UserOut.model_validate(user))
