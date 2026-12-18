import asyncio
import json
import os
import uuid
import re
import unicodedata
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from google import genai
from google.genai import types

from lib.db import db
from lib.auth import get_current_user, require_admin
from lib.penal_code import PENAL_CODE
from models.bo import (
    Agora, Artigo, Flags, Guarnicao, GuarnicaoIn, HistoricoRequest, HistoricoResponse,
    Material, MaterialGrupo, MaterialGrupoIn, MaterialIn, MaterialQtd, Situacao, SituacaoIn, Policial, PolicialIn, PreencherRequest, PreencherResponse,
    Suspeito, SuspeitoIn, TipoOcorrencia, TipoOcorrenciaIn, Veiculo, VeiculoIn, Viatura, ViaturaIn,
)

router = APIRouter()


@router.get("/codigo-penal", response_model=list[Artigo])
async def codigo_penal():
    return PENAL_CODE


@router.get("/agora", response_model=Agora)
async def agora():
    now = datetime.now(ZoneInfo(os.environ.get("APP_TZ", "America/Sao_Paulo")))
    return Agora(data=now.strftime("%d/%m/%Y"), hora=now.strftime("%H:%M"))


# ---- Auditoria ----
async def _write_log(user: dict, action: str, category: str, description: str, details: dict | None = None) -> None:
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()), "action": action, "category": category,
        "description": description, "details": details or {},
        "user_id": user.get("id", ""), "username": user.get("username", ""),
        "nome": user.get("nome", ""), "created_at": datetime.now(timezone.utc),
    })


class BOLogRequest(BaseModel):
    conteudo: str = ""
    formato: str = ""
    guarnicao: str = ""
    viatura: str = ""


@router.post("/logs/bo")
async def registrar_bo_log(body: BOLogRequest, user: dict = Depends(get_current_user)):
    await _write_log(user, "bo_gerado", "boletim", "Gerou/Exportou um B.O", body.model_dump())
    return {"ok": True}


@router.get("/logs")
async def listar_logs(_: dict = Depends(require_admin), limit: int = 500):
    limit = max(1, min(limit, 1000))
    return await db.audit_logs.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)


# ---- CRUD genérico para cadastros ----
def register_crud(path: str, collection: str, In: type[BaseModel], Out: type[BaseModel]) -> None:
    col = db[collection]

    @router.get(f"/{path}", response_model=list[Out], name=f"list_{path}")
    async def list_items():
        return await col.find({}, {"_id": 0}).to_list(2000)

    @router.post(f"/{path}", response_model=Out, name=f"create_{path}")
    async def create_item(body: In, user: dict = Depends(get_current_user)):  # type: ignore[valid-type]
        obj = Out(**body.model_dump())
        await col.insert_one(obj.model_dump())
        await _write_log(user, "cadastro_criado", path, f"Criou {path}", {"registro_id": obj.id, "dados": body.model_dump()})
        return obj

    @router.put(f"/{path}/{{item_id}}", response_model=Out, name=f"update_{path}")
    async def update_item(item_id: str, body: In, user: dict = Depends(get_current_user)):  # type: ignore[valid-type]
        old = await col.find_one({"id": item_id}, {"_id": 0})
        if not old:
            raise HTTPException(404, "não encontrado")
        res = await col.update_one({"id": item_id}, {"$set": body.model_dump()})
        if res.matched_count == 0:
            raise HTTPException(404, "não encontrado")
        await _write_log(user, "cadastro_editado", path, f"Editou {path}", {"registro_id": item_id, "antes": old, "depois": body.model_dump()})
        return Out(id=item_id, **body.model_dump())

    @router.delete(f"/{path}/{{item_id}}", name=f"delete_{path}")
    async def delete_item(item_id: str, user: dict = Depends(get_current_user)):
        old = await col.find_one({"id": item_id}, {"_id": 0})
        res = await col.delete_one({"id": item_id})
        if res.deleted_count == 0:
            raise HTTPException(404, "não encontrado")
        await _write_log(user, "cadastro_excluido", path, f"Excluiu {path}", {"registro_id": item_id, "dados": old or {}})
        return {"ok": True}


register_crud("guarnicoes", "guarnicoes", GuarnicaoIn, Guarnicao)
register_crud("viaturas", "viaturas", ViaturaIn, Viatura)
register_crud("policiais", "policiais", PolicialIn, Policial)
register_crud("suspeitos", "suspeitos", SuspeitoIn, Suspeito)
register_crud("veiculos", "veiculos", VeiculoIn, Veiculo)
register_crud("tipos-ocorrencia", "tipos_ocorrencia", TipoOcorrenciaIn, TipoOcorrencia)
register_crud("materiais", "materiais", MaterialIn, Material)
register_crud("material-grupos", "material_grupos", MaterialGrupoIn, MaterialGrupo)
register_crud("situacoes-veiculo", "situacoes_veiculo", SituacaoIn, Situacao)


# ---- IA ----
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

REGRAS_HISTORICO = (
    "Regras do HISTÓRICO DA OCORRÊNCIA: português do Brasil, linguagem policial formal, 3ª pessoa, pretérito, "
    "ordem cronológica, 2 a 4 parágrafos. Use o MODELO como base de estilo e estrutura, mas ADAPTE aos fatos: "
    "remova trechos que não aconteceram (ex.: se não houve capotamento, não mencione) e acrescente os fatos "
    "informados. Itens que não aconteceram devem ser simplesmente omitidos — nunca escreva frases como "
    "'não houve colisões' ou 'sem registro de disparos'. Não invente fatos graves não informados. "
    "Sem markdown, títulos, listas ou aspas.\n\n"
    f"MODELO:\n{MODELO_HISTORICO}"
)

SYSTEM_HISTORICO = (
    "Você redige o HISTÓRICO DA OCORRÊNCIA de Boletins de Ocorrência policiais de um servidor de roleplay "
    "(GTA RP). Retorne SOMENTE o texto do histórico.\n\n" + REGRAS_HISTORICO
)

DESFECHOS = [
    "Capturado e conduzido à delegacia",
    "Rendeu-se e foi conduzido à delegacia",
    "Ferido, encaminhado ao hospital e depois à delegacia",
    "Evadiu-se do local, não sendo localizado",
]


def _sim(v: bool) -> str:
    return "SIM" if v else "NÃO"


async def _llm(system: str, text: str, *, json_mode: bool = False, max_output_tokens: int = 1800) -> str:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(500, "GEMINI_API_KEY não configurada no servidor")

    model = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
    client = genai.Client(api_key=api_key).aio
    # Gemini 3.x responde mais rápido com esforço de raciocínio LOW para tarefas
    # estruturadas e repetitivas como preencher B.O. e redigir histórico.
    config = types.GenerateContentConfig(
        system_instruction=system,
        max_output_tokens=max_output_tokens,
        response_mime_type="application/json" if json_mode else "text/plain",
        thinking_config=types.ThinkingConfig(thinking_level="LOW"),
    )
    # Sem timeout artificial no backend: a resposta pode concluir mesmo quando
    # o modelo demora mais que o limite antigo de 150 segundos.
    retries = max(0, min(int(os.environ.get("GEMINI_RETRIES", "1")), 1))
    try:
        for attempt in range(retries + 1):
            try:
                response = await client.models.generate_content(
                    model=model,
                    contents=text,
                    config=config,
                )
                result = (response.text or "").strip()
                if not result:
                    raise HTTPException(502, "A IA retornou uma resposta vazia. Tente novamente.")
                return result
            except HTTPException:
                raise
            except Exception as exc:
                message = str(exc).lower()
                transient = any(token in message for token in ("429", "500", "502", "503", "504", "resource_exhausted", "unavailable", "temporarily"))
                if transient and attempt < retries and "429" not in message and "resource_exhausted" not in message:
                    await asyncio.sleep(0.6)
                    continue
                import logging
                logging.exception("Falha ao consultar a API do Gemini")
                if "429" in message or "resource_exhausted" in message:
                    raise HTTPException(429, "Limite de requisições da IA atingido. Aguarde um pouco e tente novamente.") from exc
                raise HTTPException(502, "Falha ao consultar a IA. Verifique GEMINI_API_KEY, GEMINI_MODEL e os limites da conta.") from exc
    finally:
        await client.aclose()


@router.post("/historico/gerar", response_model=HistoricoResponse)
async def gerar_historico(req: HistoricoRequest):
    fatos = (
        f"Guarnição: {req.guarnicao or 'não informada'}\n"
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
    text = await _llm(SYSTEM_HISTORICO, f"FATOS:\n{fatos}\n\nRedija o histórico.", max_output_tokens=650)
    return HistoricoResponse(historico=text)


# ---- IA: preenchimento automático a partir do relato ----
SCHEMA_PREENCHER = """{
  "guarnicao_id": "<id da lista GUARNIÇÕES ou vazio>",
  "viatura": {"id": "<id existente ou vazio>", "prefixo": "<prefixo se nova>", "tipo": "carro|moto"},
  "tipo": {"id": "<id existente ou vazio>", "nome": "<nome se novo>"},
  "local": "<local dos fatos>",
  "equipe": {
    "encarregado": {"id": "", "nome": "", "patente": "", "guarnicao_id": ""},
    "r2": {"id": "", "nome": "", "patente": "", "guarnicao_id": ""},
    "aux3": {"id": "", "nome": "", "patente": "", "guarnicao_id": ""},
    "aux4": {"id": "", "nome": "", "patente": "", "guarnicao_id": ""},
    "aux5": {"id": "", "nome": "", "patente": "", "guarnicao_id": ""}
  },
  "envolvidos": [{"id": "<id existente ou vazio>", "nome": "", "rg": ""}],
  "veiculo": {"id": "<id existente ou vazio>", "modelo": "", "cor": "", "placa": ""},
  "veiculo_situacao": {"id": "<id da lista SITUAÇÕES ou vazio>", "nome": "<nome se nova>"},
  "materiais": [{"id": "<id existente ou vazio>", "nome": "", "qtd": "<ex: 02>"}],
  "artigos": ["<código do artigo, ex: 33, 155§2>"],
  "flags": {"ordem_parada_desobedecida": false, "fuga_veiculo": false, "direcao_perigosa": false,
            "colisoes": false, "capotou": false, "fuga_a_pe": false, "resistencia": false, "disparos": false},
  "tipo_veiculo": "<descrição curta do veículo do suspeito>",
  "desfecho": "<uma das opções DESFECHOS>",
  "historico": "<texto do histórico>"
}"""


def _parse_json(text: str) -> dict:
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < 0:
        raise HTTPException(502, "A IA não retornou um JSON válido")
    try:
        return json.loads(text[start:end + 1])
    except json.JSONDecodeError:
        raise HTTPException(502, "A IA não retornou um JSON válido")


async def _ensure(col: str, ref: dict | None, model: type[BaseModel], data: dict, key: str,
                  label: str, criados: list[str], user: dict | None = None) -> str:
    """Retorna o id existente, encontra pelo nome (case-insensitive) ou cadastra um novo."""
    ref = ref or {}
    rid = str(ref.get("id") or "")
    if rid and await db[col].find_one({"id": rid}):
        return rid
    name = str(data.get(key) or "").strip()
    if not name:
        return ""
    found = await db[col].find_one({key: {"$regex": f"^{re.escape(name)}$", "$options": "i"}})
    if found:
        return found["id"]
    obj = model(**data)
    await db[col].insert_one(obj.model_dump())
    criados.append(f"{label}: {name}")
    if user:
        await _write_log(user, "cadastro_criado", col, f"Cadastro {label} criado automaticamente pela IA", {"registro_id": obj.id, "dados": obj.model_dump(), "origem": "IA"})
    return obj.id  # type: ignore[attr-defined]


def _relevant_docs(docs: list[dict], relato: str, fields: list[str], limit: int = 70) -> list[dict]:
    """Reduz o contexto enviado ao modelo, mantendo primeiro os cadastros citados no relato."""
    def normalize(value: str) -> str:
        raw = unicodedata.normalize("NFKD", value.lower())
        return "".join(ch for ch in raw if not unicodedata.combining(ch))

    tokens = {t for t in re.findall(r"[a-z0-9]+", normalize(relato)) if len(t) >= 3}
    ranked: list[tuple[int, int, dict]] = []
    for index, doc in enumerate(docs):
        value = normalize(" ".join(str(doc.get(field, "")) for field in fields))
        score = sum(1 for token in tokens if token in value)
        if score:
            ranked.append((score, -index, doc))
    if not ranked:
        return docs[:limit]
    ranked.sort(reverse=True, key=lambda item: (item[0], item[1]))
    return [item[2] for item in ranked[:limit]]


def _fmt(docs: list[dict], fields: list[str]) -> str:
    return "\n".join(" | ".join(str(d.get(f, "")) for f in ["id", *fields]) for d in docs) or "(vazio)"


@router.post("/bo/preencher", response_model=PreencherResponse)
async def preencher_bo(req: PreencherRequest, user: dict = Depends(get_current_user)):
    guarn, viat, pols, susp, veics, tipos, mats, grupos_docs, sits = await asyncio.gather(
        db.guarnicoes.find({}, {"_id": 0, "id": 1, "nome": 1, "corporacao": 1}).to_list(500),
        db.viaturas.find({}, {"_id": 0, "id": 1, "prefixo": 1, "modelo": 1, "placa": 1, "guarnicao_id": 1, "tipo": 1}).to_list(1000),
        db.policiais.find({}, {"_id": 0, "id": 1, "patente": 1, "nome": 1, "id_rp": 1, "guarnicao_id": 1}).to_list(1000),
        db.suspeitos.find({}, {"_id": 0, "id": 1, "nome": 1, "rg": 1}).to_list(2000),
        db.veiculos.find({}, {"_id": 0, "id": 1, "suspeito_id": 1, "modelo": 1, "cor": 1, "placa": 1}).to_list(2000),
        db.tipos_ocorrencia.find({}, {"_id": 0, "id": 1, "nome": 1}).to_list(1000),
        db.materiais.find({}, {"_id": 0, "id": 1, "nome": 1, "grupo_id": 1}).to_list(1000),
        db.material_grupos.find({}, {"_id": 0, "id": 1, "nome": 1}).to_list(500),
        db.situacoes_veiculo.find({}, {"_id": 0, "id": 1, "nome": 1}).to_list(200),
    )
    grupos = {g["id"]: g["nome"] for g in grupos_docs}
    for m in mats:
        m["grupo"] = grupos.get(m.get("grupo_id", ""), "item único")

    contexto = (
        f"GUARNIÇÕES (id | nome | corporação):\n{_fmt(guarn, ['nome', 'corporacao'])}\n\n"
        f"VIATURAS (id | prefixo | guarnicao_id | tipo):\n{_fmt(_relevant_docs(viat, req.relato, ['prefixo', 'modelo', 'placa'], 35), ['prefixo', 'guarnicao_id', 'tipo'])}\n\n"
        f"POLICIAIS (id | patente | nome | id_rp | guarnicao_id):\n{_fmt(_relevant_docs(pols, req.relato, ['patente', 'nome', 'id_rp'], 35), ['patente', 'nome', 'id_rp', 'guarnicao_id'])}\n\n"
        f"SUSPEITOS (id | nome | rg):\n{_fmt(_relevant_docs(susp, req.relato, ['nome', 'rg'], 35), ['nome', 'rg'])}\n\n"
        f"VEÍCULOS (id | suspeito_id | modelo | cor | placa):\n{_fmt(_relevant_docs(veics, req.relato, ['modelo', 'cor', 'placa'], 35), ['suspeito_id', 'modelo', 'cor', 'placa'])}\n\n"
        f"TIPOS DE OCORRÊNCIA (id | nome):\n{_fmt(_relevant_docs(tipos, req.relato, ['nome'], 35), ['nome'])}\n\n"
        f"MATERIAIS (id | nome | grupo):\n{_fmt(_relevant_docs(mats, req.relato, ['nome', 'grupo'], 35), ['nome', 'grupo'])}\n\n"
        f"SITUAÇÕES DO VEÍCULO (id | nome):\n{_fmt(_relevant_docs(sits, req.relato, ['nome'], 40), ['nome'])}\n\n"
        "CÓDIGO PENAL (art | crime):\n"
        + "\n".join(f"{a['art']} | {a['crime']}" for a in PENAL_CODE)
        + "\n\nDESFECHOS:\n" + "\n".join(DESFECHOS)
    )
    system = (
        "Você preenche Boletins de Ocorrência policiais de um servidor GTA RP a partir do relato do policial. "
        "Use os cadastros fornecidos: sempre que algo do relato corresponder a um item existente, use o id dele. "
        "Só preencha nome/prefixo de novos itens quando não existir correspondente. Enquadre os artigos do "
        "código penal cabíveis aos fatos. Deixe campos vazios quando o relato não informar. "
        "IMPORTANTE: 'viatura' é o veículo da POLÍCIA; 'veiculo', 'veiculo_situacao' e 'tipo_veiculo' referem-se "
        "SOMENTE ao veículo do SUSPEITO. Se o relato não citar explicitamente um veículo do suspeito, deixe "
        "'veiculo', 'veiculo_situacao' e 'tipo_veiculo' vazios e não mencione veículo do suspeito no histórico — "
        "nunca copie o modelo/placa da viatura para o veículo do suspeito. Para materiais, escolha o item mais "
        "específico da lista (ex.: 'Glock 18c' em vez de 'Pistolas'). Em 'tipo', SEMPRE escolha o id do TIPO DE "
        "OCORRÊNCIA da lista que melhor corresponda ao fato principal (só crie um novo se nenhum servir). Nos "
        "policiais, 'nome' é só o nome de guerra SEM a patente (ex.: patente 'Sgt PM', nome 'Rocha'). "
        "Regras especiais de seleção: DEJEM PM pode usar policiais de qualquer guarnição PM, mas suas viaturas "
        "devem pertencer exclusivamente à guarnição 49º BPM/M; DECAP pode usar policiais de qualquer guarnição PC; "
        "RONDA CIDADÃ pode usar policiais de qualquer guarnição GCM. Nas demais guarnições, use policiais da própria guarnição. "
        "Responda SOMENTE com um JSON válido neste formato:\n" + SCHEMA_PREENCHER + "\n\n" + REGRAS_HISTORICO
    )
    data = _parse_json(await _llm(system, f"CADASTROS:\n{contexto}\n\nRELATO DO POLICIAL:\n{req.relato}", json_mode=True, max_output_tokens=1800))

    criados: list[str] = []
    out = PreencherResponse()
    gids = {g["id"] for g in guarn}
    out.guarnicao_id = data.get("guarnicao_id") if data.get("guarnicao_id") in gids else ""

    v = data.get("viatura") or {}
    selected_guarn = next((g for g in guarn if g["id"] == out.guarnicao_id), {})
    is_dejem_pm = selected_guarn.get("corporacao") == "PM" and "DEJEM" in selected_guarn.get("nome", "").upper()
    viatura_guarnicao_id = out.guarnicao_id
    if is_dejem_pm:
        guarn_49 = next((g for g in guarn if g.get("corporacao") == "PM" and re.search(r"49º?\s*BPM/M", g.get("nome", ""), re.I)), None)
        viatura_guarnicao_id = guarn_49["id"] if guarn_49 else ""
        selected_vtr = next((x for x in viat if x.get("id") == v.get("id") or (v.get("prefixo") and x.get("prefixo", "").lower() == str(v.get("prefixo")).lower())), None)
        if selected_vtr and selected_vtr.get("guarnicao_id") != viatura_guarnicao_id:
            v = {}  # impede a IA de selecionar viatura de outra guarnição no DEJEM PM
    out.viatura_id = await _ensure(
        "viaturas", v, Viatura,
        {"prefixo": v.get("prefixo", ""), "guarnicao_id": viatura_guarnicao_id,
         "tipo": "moto" if v.get("tipo") == "moto" else "carro"},
        "prefixo", "Viatura", criados, user=user,
    )
    t = data.get("tipo") or {}
    out.tipo_id = await _ensure("tipos_ocorrencia", t, TipoOcorrencia, {"nome": t.get("nome", "")}, "nome",
                                "Tipo de ocorrência", criados, user=user)
    out.local = str(data.get("local") or "")

    equipe = data.get("equipe") or {}
    for k in ("encarregado", "r2", "aux3", "aux4", "aux5"):
        p = dict(equipe.get(k) or {})
        pat, nome = str(p.get("patente") or "").strip(), str(p.get("nome") or "").strip()
        if pat and nome.lower().startswith(pat.lower() + " "):
            p["nome"] = nome[len(pat):].strip()  # evita "Sgt Sgt Rocha"
        pid = await _ensure("policiais", p, Policial, {"nome": p.get("nome", ""), "patente": p.get("patente", ""), "guarnicao_id": (p.get("guarnicao_id") or out.guarnicao_id)},
                            "nome", "Policial", criados, user=user)
        setattr(out, k, pid)

    for e in data.get("envolvidos") or []:
        sid = await _ensure("suspeitos", e, Suspeito, {"nome": e.get("nome", ""), "rg": e.get("rg", "")},
                            "nome", "Suspeito", criados, user=user)
        if sid and sid not in out.suspeito_ids:
            out.suspeito_ids.append(sid)

    ve = data.get("veiculo") or {}
    vtr_doc = next((x for x in viat if x["id"] == out.viatura_id), None) or {}
    vtr_vals = {str(vtr_doc.get(k, "")).strip().lower() for k in ("prefixo", "modelo", "placa")} - {""}
    if {str(ve.get(k, "")).strip().lower() for k in ("modelo", "placa")} & vtr_vals:
        ve = {}  # a IA confundiu a viatura com o veículo do suspeito
    out.veiculo_id = await _ensure(
        "veiculos", ve, Veiculo,
        {"modelo": ve.get("modelo", ""), "cor": ve.get("cor", ""), "placa": ve.get("placa", ""),
         "suspeito_id": out.suspeito_ids[0] if out.suspeito_ids else ""},
        "modelo", "Veículo", criados, user=user,
    )
    sv = data.get("veiculo_situacao") or {}
    if isinstance(sv, str):
        sv = {"nome": sv}
    out.veiculo_situacao_id = (
        await _ensure("situacoes_veiculo", sv, Situacao, {"nome": sv.get("nome", "")}, "nome", "Situação", criados, user=user)
        if out.veiculo_id else ""
    )

    for m in data.get("materiais") or []:
        mid = await _ensure("materiais", m, Material, {"nome": m.get("nome", "")}, "nome", "Material", criados, user=user)
        if mid:
            out.materiais.append(MaterialQtd(material_id=mid, qtd=str(m.get("qtd") or "")))

    arts = {a["art"] for a in PENAL_CODE}
    out.artigos = [str(a) for a in data.get("artigos") or [] if str(a) in arts]
    try:
        out.flags = Flags(**(data.get("flags") or {}))
    except Exception:
        out.flags = Flags()
    out.tipo_veiculo = str(data.get("tipo_veiculo") or "")
    if any(v in out.tipo_veiculo.lower() for v in vtr_vals):
        out.tipo_veiculo = ""
    out.desfecho = str(data.get("desfecho") or "")
    out.historico = str(data.get("historico") or "")
    out.criados = criados
    return out
