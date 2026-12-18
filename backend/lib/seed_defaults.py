"""Dados padrão inseridos na subida (idempotente: só insere quando ainda não existem)."""

from lib.db import db
from lib.penal_code import PENAL_CODE
from models.bo import Guarnicao, Material, MaterialGrupo, Situacao, TipoOcorrencia

GUARNICOES = {
    "PM": [
        "CMTG", "CPC", "CPChq", "DPM", "49º BPM/M", "DEJEM PM", "CIA de Força Tática", "1º BPChq — ROTA",
        "2º BPChq — Anchieta", "3º BPChq — Humaitá", "4º BPChq — COE", "CAEP", "BAEP", "CAvPM", "4º BPRv",
    ],
    "PC": ["DECAP", "DEIC", "DHPP", "DENARC", "DIPOL", "GER", "GOE", "GARRA", "CERCO", "SAT"],
    "GCM": ["RONDA CIDADÃ", "ROMU", "ROMO", "IDAM", "DITRAN"],
}

MATERIAL_GRUPOS = {
    "Pistolas": ["Glock 18c", "Glock de Roupa", "FiveSeven"],
    "Itens Ilegais": ["Algema", "Capuz", "Carregador Extendido", "LockPicks"],
    "SubMetralhadora": ["Aug"],
    "Fuzil": ["AK", "G36"],
    "Munições": ["Munições de Pistola", "Munições de Fuzil", "Munições de Submetralhadora"],
    "Drogas": ["Metafetamina", "Maconha", "Cocaina", "Oxicodona", "Cannabis", "Lean"],
}
ITENS_UNICOS = ["Colete Balistico", "Dinheiro Sujo", "Arma Branca", "Explosivos (C4)"]

SITUACOES = ["Apreendido", "Não Apreendido", "Não Localizado"]


async def seed_defaults() -> None:
    if await db.guarnicoes.count_documents({}) == 0:
        await db.guarnicoes.insert_many(
            [Guarnicao(nome=n, corporacao=c).model_dump() for c, nomes in GUARNICOES.items() for n in nomes]
        )
    else:
        # Atualiza instalações já existentes sem duplicar as unidades especiais.
        if not await db.guarnicoes.find_one({"nome": "DEJEM PM", "corporacao": "PM"}):
            await db.guarnicoes.insert_one(Guarnicao(nome="DEJEM PM", corporacao="PM").model_dump())
    if await db.tipos_ocorrencia.count_documents({}) == 0:
        nomes = list(dict.fromkeys(a["crime"].title() for a in PENAL_CODE))
        await db.tipos_ocorrencia.insert_many([TipoOcorrencia(nome=n).model_dump() for n in nomes])
    if await db.situacoes_veiculo.count_documents({}) == 0:
        await db.situacoes_veiculo.insert_many([Situacao(nome=n).model_dump() for n in SITUACOES])
    # marcador: só semeia os grupos uma vez (se o usuário apagar todos, não voltam)
    if not await db.app_meta.find_one({"key": "materiais_v2"}):
        for gnome, itens in MATERIAL_GRUPOS.items():
            g = MaterialGrupo(nome=gnome)
            await db.material_grupos.insert_one(g.model_dump())
            await db.materiais.insert_many([Material(nome=i, grupo_id=g.id).model_dump() for i in itens])
        await db.materiais.insert_many([Material(nome=i).model_dump() for i in ITENS_UNICOS])
        await db.app_meta.insert_one({"key": "materiais_v2"})
