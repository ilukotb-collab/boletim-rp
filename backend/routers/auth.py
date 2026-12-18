import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from pymongo.errors import DuplicateKeyError

from lib.auth import COOKIE, TOKEN_DAYS, create_token, get_current_user, hash_password, require_admin, verify_password
from lib.db import db
from models.auth import CadastroSolicitacaoRequest, LoginRequest, SenhaChange, Usuario, UsuarioCreate, UsuarioUpdate

router = APIRouter()

MAX_FAILS = 5
LOCK_MIN = 15


def _public(u: dict) -> Usuario:
    return Usuario(**{k: u.get(k) for k in ("id", "username", "nome", "role", "ativo") if u.get(k) is not None})


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


# ---- Sessão ----
@router.post("/auth/login", response_model=Usuario)
async def login(body: LoginRequest, response: Response):
    key = body.username.strip().lower()
    now = datetime.now(timezone.utc)
    att = await db.login_attempts.find_one({"key": key})
    if att and att.get("locked_until") and _aware(att["locked_until"]) > now:
        raise HTTPException(429, f"Muitas tentativas. Tente novamente em {LOCK_MIN} minutos.")

    user = await db.users.find_one({"username_lower": key}, {"_id": 0})
    if not user:
        pending = await db.registration_requests.find_one({"username_lower": key}, {"_id": 1})
        if pending:
            raise HTTPException(403, "Sua solicitação de cadastro está aguardando aprovação do administrador.")
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        fails = (att or {}).get("count", 0) + 1
        upd = {"count": fails, "updated_at": now}
        if fails >= MAX_FAILS:
            upd = {"count": 0, "locked_until": now + timedelta(minutes=LOCK_MIN), "updated_at": now}
        await db.login_attempts.update_one({"key": key}, {"$set": upd}, upsert=True)
        raise HTTPException(401, "Usuário ou senha incorretos")
    if not user.get("ativo", True):
        raise HTTPException(403, "Usuário desativado. Fale com o administrador.")

    await db.login_attempts.delete_one({"key": key})
    response.set_cookie(
        COOKIE, create_token(user["id"]), httponly=True, secure=True, samesite="lax",
        max_age=TOKEN_DAYS * 86400, path="/",
    )
    return _public(user)


@router.post("/auth/solicitar-cadastro")
async def solicitar_cadastro(body: CadastroSolicitacaoRequest):
    """Recebe solicitação pública; a conta só passa a existir após aprovação administrativa."""
    key = body.username.strip().lower()
    if await db.users.find_one({"username_lower": key}, {"_id": 1}):
        raise HTTPException(409, "Esse nome de usuário já está cadastrado.")
    if await db.registration_requests.find_one({"username_lower": key}, {"_id": 1}):
        raise HTTPException(409, "Já existe uma solicitação pendente para esse usuário.")

    doc = {
        "id": str(uuid.uuid4()),
        "username": body.username.strip(),
        "username_lower": key,
        "nome": body.nome.strip(),
        "password_hash": hash_password(body.password),
        "created_at": datetime.now(timezone.utc),
    }
    try:
        await db.registration_requests.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "Já existe uma solicitação pendente para esse usuário.")
    return {"ok": True, "message": "Solicitação enviada. Aguarde a aprovação do administrador."}


@router.get("/solicitacoes-cadastro")
async def listar_solicitacoes(_: dict = Depends(require_admin)):
    docs = await db.registration_requests.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", 1).to_list(500)
    return docs


@router.post("/solicitacoes-cadastro/{request_id}/aprovar", response_model=Usuario)
async def aprovar_solicitacao(request_id: str, admin: dict = Depends(require_admin)):
    req = await db.registration_requests.find_one({"id": request_id}, {"_id": 0})
    if not req:
        raise HTTPException(404, "Solicitação não encontrada ou já processada.")
    if await db.users.find_one({"username_lower": req["username_lower"]}, {"_id": 1}):
        raise HTTPException(409, "Esse login já foi utilizado por outra conta. Rejeite esta solicitação.")

    user_doc = {
        "id": str(uuid.uuid4()),
        "username": req["username"],
        "username_lower": req["username_lower"],
        "nome": req.get("nome", ""),
        "role": "policial",
        "ativo": True,
        "password_hash": req["password_hash"],
        "created_at": datetime.now(timezone.utc),
        "approved_at": datetime.now(timezone.utc),
        "approved_by": admin.get("id", ""),
    }
    try:
        await db.users.insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(409, "Esse login já está cadastrado.")
    await db.registration_requests.delete_one({"id": request_id})
    await db.audit_logs.insert_one({
        "id": uuid.uuid4().hex,
        "event_type": "cadastro_aprovado",
        "entity": "users",
        "record_id": user_doc["id"],
        "record_label": user_doc["username"],
        "actor_id": admin.get("id", ""),
        "actor_name": admin.get("nome") or admin.get("username", "Administrador"),
        "actor_username": admin.get("username", ""),
        "details": {"nome": user_doc["nome"]},
        "created_at": datetime.now(timezone.utc),
    })
    return _public(user_doc)


@router.delete("/solicitacoes-cadastro/{request_id}")
async def rejeitar_solicitacao(request_id: str, admin: dict = Depends(require_admin)):
    req = await db.registration_requests.find_one({"id": request_id}, {"_id": 0, "password_hash": 0})
    if not req:
        raise HTTPException(404, "Solicitação não encontrada ou já processada.")
    await db.registration_requests.delete_one({"id": request_id})
    await db.audit_logs.insert_one({
        "id": uuid.uuid4().hex,
        "event_type": "cadastro_rejeitado",
        "entity": "registration_requests",
        "record_id": request_id,
        "record_label": req.get("username", "Solicitação"),
        "actor_id": admin.get("id", ""),
        "actor_name": admin.get("nome") or admin.get("username", "Administrador"),
        "actor_username": admin.get("username", ""),
        "details": {"nome": req.get("nome", "")},
        "created_at": datetime.now(timezone.utc),
    })
    return {"ok": True}


@router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="lax")
    return {"ok": True}


@router.get("/auth/me", response_model=Usuario)
async def me(user: dict = Depends(get_current_user)):
    return _public(user)


@router.post("/auth/senha")
async def trocar_senha(body: SenhaChange, user: dict = Depends(get_current_user)):
    if not verify_password(body.atual, user.get("password_hash", "")):
        raise HTTPException(400, "Senha atual incorreta")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.nova)}})
    return {"ok": True}


# ---- Gestão de usuários (somente admin) ----
@router.get("/usuarios", response_model=list[Usuario])
async def listar(_: dict = Depends(require_admin)):
    docs = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("username_lower", 1).to_list(1000)
    return [_public(d) for d in docs]


@router.post("/usuarios", response_model=Usuario)
async def criar(body: UsuarioCreate, _: dict = Depends(require_admin)):
    key = body.username.lower()
    if await db.users.find_one({"username_lower": key}):
        raise HTTPException(409, "Já existe um usuário com esse login")
    doc = {
        "id": str(uuid.uuid4()), "username": body.username, "username_lower": key, "nome": body.nome,
        "role": body.role, "ativo": True, "password_hash": hash_password(body.password),
        "created_at": datetime.now(timezone.utc),
    }
    await db.users.insert_one(doc)
    return _public(doc)


async def _guard_last_admin(target: dict, still_admin: bool) -> None:
    if target.get("role") == "admin" and not still_admin:
        if await db.users.count_documents({"role": "admin", "ativo": True}) <= 1:
            raise HTTPException(400, "É preciso manter pelo menos um administrador ativo")


@router.put("/usuarios/{user_id}", response_model=Usuario)
async def atualizar(user_id: str, body: UsuarioUpdate, admin: dict = Depends(require_admin)):
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(404, "Usuário não encontrado")
    await _guard_last_admin(target, body.role == "admin" and body.ativo)
    upd: dict = {"nome": body.nome, "role": body.role, "ativo": body.ativo}
    if body.password:
        if len(body.password) < 6:
            raise HTTPException(422, "A senha deve ter pelo menos 6 caracteres")
        upd["password_hash"] = hash_password(body.password)
    await db.users.update_one({"id": user_id}, {"$set": upd})
    return _public({**target, **upd})


@router.delete("/usuarios/{user_id}")
async def remover(user_id: str, admin: dict = Depends(require_admin)):
    if user_id == admin["id"]:
        raise HTTPException(400, "Você não pode remover o próprio usuário")
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(404, "Usuário não encontrado")
    await _guard_last_admin(target, False)
    await db.users.delete_one({"id": user_id})
    return {"ok": True}
