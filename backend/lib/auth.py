import os
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import HTTPException, Request

from lib.db import db

COOKIE = "access_token"
TOKEN_DAYS = 7


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except ValueError:
        return False


def create_token(user_id: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(days=TOKEN_DAYS)
    return jwt.encode({"sub": user_id, "exp": exp}, os.environ["JWT_SECRET"], algorithm="HS256")


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Não autenticado")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Sessão expirada, entre novamente")
    user = await db.users.find_one({"id": payload.get("sub")}, {"_id": 0})
    if not user or not user.get("ativo", True):
        raise HTTPException(401, "Usuário inativo ou removido")
    return user


async def require_admin(request: Request) -> dict:
    user = await get_current_user(request)
    if user.get("role") != "admin":
        raise HTTPException(403, "Apenas o administrador pode fazer isso")
    return user


async def seed_admin() -> None:
    """Cria o admin só se não existir — nunca sobrescreve uma senha alterada no app publicado."""
    username = os.environ.get("ADMIN_USERNAME", "Admin")
    password = os.environ.get("ADMIN_PASSWORD")
    if not password or await db.users.find_one({"username_lower": username.lower()}):
        return
    await db.users.insert_one({
        "id": str(uuid.uuid4()),
        "username": username,
        "username_lower": username.lower(),
        "nome": "Administrador",
        "role": "admin",
        "ativo": True,
        "password_hash": hash_password(password),
        "created_at": datetime.now(timezone.utc),
    })
