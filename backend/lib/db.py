"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "audit_logs": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("created_at", DESCENDING)], name="created_at_desc"),
        IndexModel([("actor_id", ASCENDING)], name="actor_id"),
        IndexModel([("event_type", ASCENDING)], name="event_type"),
    ],
    "boletins": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("created_at", DESCENDING)], name="created_at_desc"),
        IndexModel([("cidade_id", ASCENDING), ("created_at", DESCENDING)], name="cidade_created_at"),
    ],
    "viaturas": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("cidade_id", ASCENDING)], name="cidade_id")],
    "policiais": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("cidade_id", ASCENDING)], name="cidade_id")],
    "hierarquia_policiais": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "suspeitos": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("cidade_id", ASCENDING)], name="cidade_id")],
    "guarnicoes": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "veiculos": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("cidade_id", ASCENDING)], name="cidade_id")],
    "tipos_ocorrencia": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "materiais": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "users": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("username_lower", ASCENDING)], name="username_lower", unique=True),
    ],
    "login_attempts": [IndexModel([("key", ASCENDING)], name="key", unique=True)],
    "registration_requests": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("username_lower", ASCENDING)], name="username_lower", unique=True),
        IndexModel([("created_at", DESCENDING)], name="created_at_desc"),
    ],
    "material_grupos": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "situacoes_veiculo": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "codigo_penal_grupos": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("nome_lower", ASCENDING)], name="nome_lower", unique=True),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
