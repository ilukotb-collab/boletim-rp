"""Dados padrão inseridos na subida (idempotente: só insere quando ainda não existem)."""

from lib.db import db
from lib.penal_code import PENAL_CODE
from models.bo import CodigoPenalGrupo, Guarnicao, HierarquiaPolicial, Material, MaterialGrupo, Situacao, TipoOcorrencia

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

HIERARQUIA_POLICIAIS = [
    *(('PM', 'Oficiais', n, i) for i, n in enumerate([
        "Coronel PM", "Tenente-Coronel PM", "Major PM", "Capitão PM", "1º Tenente PM", "2º Tenente PM",
    ], 1)),
    *(('PM', 'Praças especiais', n, i) for i, n in enumerate([
        "Aspirante a Oficial", "Cadete", "Aluno-Oficial",
    ], 1)),
    *(('PM', 'Praças', n, i) for i, n in enumerate([
        "Subtenente", "1º Sargento", "2º Sargento", "3º Sargento", "Cabo", "Soldado",
    ], 1)),
    *(('PC', 'Classes', n, i) for i, n in enumerate([
        "3ª Classe", "2ª Classe", "1ª Classe", "Classe Especial",
    ], 1)),
    *(('PC', 'Cargos', n, i) for i, n in enumerate([
        "Delegado de Polícia", "Investigador de Polícia", "Escrivão de Polícia", "Médico Legista",
        "Perito Criminal", "Papiloscopista",
    ], 1)),
    *(('GCM', 'Classes e comando', n, i) for i, n in enumerate([
        "Inspetor Superintendente", "Inspetor de Agrupamento", "Inspetor Regional", "Inspetor",
        "Subinspetor", "Classe Distinta", "Guarda Civil Metropolitano 1ª Classe",
        "Guarda Civil Metropolitano 2ª Classe", "Guarda Civil Metropolitano 3ª Classe",
    ], 1)),
]


async def seed_defaults() -> None:
    # O código anteriormente estático passa a ser o primeiro grupo editável.
    # O seed é idempotente e preserva grupos que já tenham sido criados pelo admin.
    if not await db.codigo_penal_grupos.find_one({"nome_lower": "pirituba"}, {"_id": 1}):
        group = CodigoPenalGrupo(nome="Pirituba", artigos=PENAL_CODE)
        group_doc = group.model_dump()
        group_doc["nome_lower"] = "pirituba"
        await db.codigo_penal_grupos.insert_one(group_doc)

    # Registros já existentes foram criados antes da separação por cidade.
    # Vincula-os a Pirituba uma única vez sem alterar registros já associados a outra cidade.
    pirituba = await db.codigo_penal_grupos.find_one({"nome_lower": "pirituba"}, {"_id": 0, "id": 1})
    if pirituba and pirituba.get("id"):
        legacy_city_filter = {"$or": [{"cidade_id": {"$exists": False}}, {"cidade_id": None}, {"cidade_id": ""}]}
        for collection in ("viaturas", "policiais", "suspeitos", "veiculos"):
            await db[collection].update_many(legacy_city_filter, {"$set": {"cidade_id": pirituba["id"]}})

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
    # Hierarquia por corporação: permite customização sem reintroduzir itens apagados.
    if not await db.app_meta.find_one({"key": "hierarquia_policiais_v1"}):
        if await db.hierarquia_policiais.count_documents({}) == 0:
            docs = [
                HierarquiaPolicial(corporacao=corp, grupo=grupo, nome=nome, ordem=ordem).model_dump()
                for corp, grupo, nome, ordem in HIERARQUIA_POLICIAIS
            ]
            if docs:
                await db.hierarquia_policiais.insert_many(docs)
        await db.app_meta.insert_one({"key": "hierarquia_policiais_v1"})
    # marcador: só semeia os grupos uma vez (se o usuário apagar todos, não voltam)
    if not await db.app_meta.find_one({"key": "materiais_v2"}):
        for gnome, itens in MATERIAL_GRUPOS.items():
            g = MaterialGrupo(nome=gnome)
            await db.material_grupos.insert_one(g.model_dump())
            await db.materiais.insert_many([Material(nome=i, grupo_id=g.id).model_dump() for i in itens])
        await db.materiais.insert_many([Material(nome=i).model_dump() for i in ITENS_UNICOS])
        await db.app_meta.insert_one({"key": "materiais_v2"})
