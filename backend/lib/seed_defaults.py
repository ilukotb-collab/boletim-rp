"""Dados padrão inseridos na primeira subida (idempotente: só insere se a coleção estiver vazia)."""

from lib.db import db
from lib.penal_code import PENAL_CODE
from models.bo import Guarnicao, Material, TipoOcorrencia

GUARNICOES = {
    "PM": [
        "CMTG", "CPC", "CPChq", "DPM", "49º BPM/M", "CIA de Força Tática", "1º BPChq — ROTA",
        "2º BPChq — Anchieta", "3º BPChq — Humaitá", "4º BPChq — COE", "CAEP", "BAEP", "CAvPM", "4º BPRv",
    ],
    "PC": ["DECAP", "DEIC", "DHPP", "DENARC", "DIPOL", "GER", "GOE", "GARRA", "CERCO", "SAT"],
    "GCM": ["RONDA CIDADÃ", "ROMU", "ROMO", "IDAM", "DITRAN"],
}

MATERIAIS = [
    "Pistola", "Submetralhadora", "Fuzil", "Munições", "Carregador", "Drogas", "Dinheiro sujo",
    "Lockpick", "Algema", "Capuz", "C4", "Colete balístico", "Arma branca", "Rádio comunicador", "Celular",
]


async def seed_defaults() -> None:
    if await db.guarnicoes.count_documents({}) == 0:
        await db.guarnicoes.insert_many(
            [Guarnicao(nome=n, corporacao=c).model_dump() for c, nomes in GUARNICOES.items() for n in nomes]
        )
    if await db.tipos_ocorrencia.count_documents({}) == 0:
        nomes = list(dict.fromkeys(a["crime"].title() for a in PENAL_CODE))
        await db.tipos_ocorrencia.insert_many([TipoOcorrencia(nome=n).model_dump() for n in nomes])
    if await db.materiais.count_documents({}) == 0:
        await db.materiais.insert_many([Material(nome=n).model_dump() for n in MATERIAIS])
