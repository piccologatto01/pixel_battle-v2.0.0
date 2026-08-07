# Pixel Battle

Pet-проект для портфолио: backend + веб-интерфейс для совместного размещения пикселей на полотне.

## Стек

- Python 3.12
- FastAPI
- PostgreSQL
- Redis
- Docker / Docker Compose
- HTML / CSS / JavaScript (frontend)
- JWT (PyJWT) + Argon2 (pwdlib)

## Архитектура

Проект разделен на слои:

- `api` — HTTP-эндпоинты и DI
- `services` — бизнес-логика
- `repositories` — доступ к данным
- `db` — подключения к Postgres/Redis
- `models` + `schemas` — ORM и контракт API
- `static` — frontend (canvas UI)

## Авторизация и роли

- `POST /auth/register` — регистрация, возвращает Bearer JWT
- `POST /auth/login` — вход
- `GET /auth/me` — текущий пользователь
- `GET /auth/users` — список пользователей, только роль `admin`
- `PATCH /auth/users/{id}/role` — смена роли, только `admin`
- `DELETE /pixels/area` — массовое стирание области, только `admin`

Новые аккаунты получают роль `user`. Для назначения первого администратора в локальной среде:

```bash
docker compose exec postgres psql -U pixel_user -d pixel_battle \
  -c "UPDATE users SET role = 'admin' WHERE username = 'your_username';"
```

Постановка пикселя требует заголовок `Authorization: Bearer <token>`. Имя автора берётся из JWT-сессии и не принимается от клиента.

### Права администратора

- Администратор ставит пиксели без rate limit и кулдауна.
- Администратор может стирать прямоугольную область размером до всего полотна.
- При стирании удаляется история выбранных клеток, поэтому старые цвета не появляются повторно.

Пример массового стирания:

```http
DELETE /pixels/area
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "x1": 10,
  "y1": 10,
  "x2": 25,
  "y2": 25
}
```

## Rate limiting

По умолчанию пользователь может поставить 5 пикселей за 60 секунд. Счётчики хранятся в Redis, а при превышении API отвечает `429 Too Many Requests` с заголовком `Retry-After`. Роль `admin` не ограничивается rate limit.

Настройки в `.env`: `PIXEL_RATE_LIMIT`, `PIXEL_RATE_WINDOW_SECONDS`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`.

## Быстрый старт

1. Создай env:

```bash
cp .env.example .env
```

2. Запусти сервис:

```bash
docker compose up --build
```

3. Открой приложение:

- Frontend: [http://localhost:8000](http://localhost:8000)
- Swagger UI: [http://localhost:8000/docs](http://localhost:8000/docs)
- Health: `GET /health`
- Поставить пиксель: `POST /pixels`
- Получить полотно: `GET /pixels/canvas`
- Получить последние пиксели: `GET /pixels/recent`

## Пример запроса

`POST /pixels`

```json
{
  "x": 12,
  "y": 24,
  "color_hex": "#FFAA00"
}
```
