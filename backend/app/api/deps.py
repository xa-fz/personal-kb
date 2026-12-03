import jwt
from fastapi import HTTPException, Request, status

from app.core.config import settings

COOKIE = "token"


def user_id(request: Request) -> int:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="UNAUTHORIZED")
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="UNAUTHORIZED")
    return int(payload["sub"])
