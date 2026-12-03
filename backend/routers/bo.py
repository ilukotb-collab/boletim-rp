import os
import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from emergentintegrations.llm.chat import LlmChat, UserMessage

from lib.db import db
from lib.penal_code import PENAL_CODE
from models.bo import (
    Agora, Artigo, HistoricoRequest, HistoricoResponse,
    Policial, PolicialIn, Suspeito, SuspeitoIn, Viatura, ViaturaIn,
)

router = APIRouter()


@router.get("/codigo-penal", response_model=list[Artigo])
async def codigo_penal():
    return PENAL_CODE


@router.get("/agora", response_model=Agora)
async def agora():
    now = datetime.now(ZoneInfo(os.environ.get("APP_TZ", "America/Sao_Paulo")))
    return Agora(data=now.strftime("%d/%m/%Y"), hora=now.strftime("%H:%M"))


# ---- CRUD genérico para cadastros ----
def register_crud(path: str, collection: str, In: type[BaseModel], Out: type[BaseModel]) -> None:
    col = db[collection]

    @router.get(f"/{path}", response_model=list[Out], name=f"list_{path}")
    async def list_items():
        docs = await col.find({}, {"_id": 0}).to_list(1000)
        return docs

    @router.post(f"/{path}", response_model=Out, name=f"create_{path}")
    async def create_item(body: In):  # type: ignore[valid-type]
        obj = Out(**body.model_dump())
        await col.insert_one(obj.model_dump())
        return obj

    @router.put(f"/{path}/{{item_id}}", response_model=Out, name=f"update_{path}")
    async def update_item(item_id: str, body: In):  # type: ignore[valid-type]
        res = await col.update_one({"id": item_id}, {"$set": body.model_dump()})
        if res.matched_count == 0:
            raise HTTPException(404, "não encontrado")
        return Out(id=item_id, **body.model_dump())

    @router.delete(f"/{path}/{{item_id}}", name=f"delete_{path}")
    async def delete_item(item_id: str):
        res = await col.delete_one({"id": item_id})
        if res.deleted_count == 0:
            raise HTTPException(404, "não encontrado")
        return {"ok": True}


register_crud("viaturas", "viaturas", ViaturaIn, Viatura)
register_crud("policiais", "policiais", PolicialIn, Policial)
register_crud("suspeitos", "suspeitos", SuspeitoIn, Suspeito)


# ---- IA: histórico ----
MODELO_HISTORICO = (
    "Durante o patrulhamento ostensivo foi informado via COPOM uma denuncia de (Tipo de ocorrência), "
    "nas proximidades (Onde foi a denuncia), a equipe visualizou um veículo (Tipo de veiculo ou motocicleta) "
    "em atitude suspeita, havendo fundada suspeita de envolvimento com (Tipo de ocorrência) e posteriormente o "
    "individuo foi identificado como (Nome RG:). Foi dada ordem de parada ao condutor, a qual não foi obedecida, "
    "iniciando fuga em alta contra a equipe pelas vias na cidade.\n\n"
    "Durante o acompanhamento, o condutor trafegou sobre a calçada, colocando pedestres em risco, vindo a colidir "
    "e derrubar postes no trajeto. Posteriormente perdeu o controle da direção, capotando o veículo nas proximidades "
    "de um estacionamento.\n\n"
    "Após o carro capotar, o indivíduo desembarcou e continuou a fuga a pé, sendo acompanhado e capturado pela equipe "
    "policial. Na sequência, foi conduzido à delegacia para apresentação da ocorrência e demais providências legais."
)

SYSTEM = (
    "Você redige o HISTÓRICO DA OCORRÊNCIA de Boletins de Ocorrência da Polícia Militar (3° BPChq Humaitá) "
    "para um servidor de roleplay (GTA RP). Escreva em português do Brasil, linguagem policial formal, "
    "3ª pessoa, pretérito, ordem cronológica, em 2 a 4 parágrafos. Use o MODELO abaixo como base de estilo "
    "e estrutura, mas ADAPTE aos fatos informados: remova trechos que não aconteceram (ex.: se não houve "
    "capotamento, não mencione) e acrescente os fatos informados. Itens marcados como NÃO devem ser "
    "simplesmente omitidos — nunca escreva frases como 'não houve colisões' ou 'sem registro de disparos'. "
    "Não invente fatos graves que não foram informados. Não use markdown, títulos, listas nem aspas — retorne SOMENTE o texto do histórico.\n\n"
    f"MODELO:\n{MODELO_HISTORICO}"
)


def _sim(v: bool) -> str:
    return "SIM" if v else "NÃO"


@router.post("/historico/gerar", response_model=HistoricoResponse)
async def gerar_historico(req: HistoricoRequest):
    fatos = (
        f"Tipo de ocorrência: {req.tipo_ocorrencia or 'não informado'}\n"
        f"Local da denúncia/fatos: {req.local_denuncia or 'não informado'}\n"
        f"Veículo do suspeito: {req.tipo_veiculo or 'não informado'}\n"
        f"Envolvido(s) (nome e RG/ID): {req.envolvidos or 'não informado'}\n"
        f"Ordem de parada desobedecida: {_sim(req.ordem_parada_desobedecida)}\n"
        f"Fuga em veículo: {_sim(req.fuga_veiculo)}\n"
        f"Direção perigosa / calçada / risco a pedestres: {_sim(req.direcao_perigosa)}\n"
        f"Colisões (postes, veículos etc.): {_sim(req.colisoes)}\n"
        f"Capotamento: {_sim(req.capotou)}\n"
        f"Fuga a pé: {_sim(req.fuga_a_pe)}\n"
        f"Resistência à prisão: {_sim(req.resistencia)}\n"
        f"Disparos de arma de fogo: {_sim(req.disparos)}\n"
        f"Desfecho: {req.desfecho or 'capturado e conduzido à delegacia'}\n"
        f"Material apreendido: {req.materiais or 'nenhum informado'}\n"
        f"Artigos enquadrados: {', '.join(req.artigos) or 'nenhum informado'}\n"
        f"Relato livre do policial: {req.fatos_livres or '—'}"
    )
    chat = LlmChat(
        api_key=os.environ["EMERGENT_LLM_KEY"],
        session_id=str(uuid.uuid4()),
        system_message=SYSTEM,
    ).with_model("openai", "gpt-5.2")
    try:
        text = await chat.send_message(UserMessage(text=f"FATOS:\n{fatos}\n\nRedija o histórico."))
    except Exception as exc:
        raise HTTPException(502, f"Falha ao gerar histórico: {exc}")
    return HistoricoResponse(historico=text.strip())
