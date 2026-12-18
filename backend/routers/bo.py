import asyncio
import json
import logging
import os
import re
import unicodedata
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from google import genai
from google.genai import types
import httpx

from lib.auth import get_current_user, require_admin
from lib.db import db
from lib.penal_code import PENAL_CODE
from models.bo import (
    Agora, Artigo, Flags, Guarnicao, GuarnicaoIn, HierarquiaPolicial, HierarquiaPolicialIn, HistoricoRequest, HistoricoResponse,
    Material, MaterialGrupo, MaterialGrupoIn, MaterialIn, MaterialQtd, Situacao, SituacaoIn, Policial, PolicialIn, PreencherRequest, PreencherResponse,
    BoLogRequest, Suspeito, SuspeitoIn, TipoOcorrencia, TipoOcorrenciaIn, Veiculo, VeiculoIn, Viatura, ViaturaIn,
)

router = APIRouter()


@router.get("/codigo-penal", response_model=list[Artigo])
async def codigo_penal():
    return PENAL_CODE


@router.get("/agora", response_model=Agora)
async def agora():
    now = datetime.now(ZoneInfo(os.environ.get("APP_TZ", "America/Sao_Paulo")))
    return Agora(data=now.strftime("%d/%m/%Y"), hora=now.strftime("%H:%M"))


# ---- Auditoria e CRUD genérico para cadastros ----
logger = logging.getLogger(__name__)


def _record_label(data: dict) -> str:
    for key in ("nome", "prefixo", "modelo", "username", "id_rp"):
        value = str(data.get(key) or "").strip()
        if value:
            return value[:160]
    return "Registro"


async def _write_audit(
    user: dict,
    event_type: str,
    entity: str,
    record_id: str,
    record_label: str,
    details: dict | None = None,
) -> None:
    await db.audit_logs.insert_one({
        "id": uuid.uuid4().hex,
        "event_type": event_type,
        "entity": entity,
        "record_id": record_id,
        "record_label": record_label,
        "actor_id": user.get("id", ""),
        "actor_name": user.get("nome") or user.get("username") or "Usuário",
        "actor_username": user.get("username", ""),
        "details": details or {},
        "created_at": datetime.now(timezone.utc),
    })


def register_crud(path: str, collection: str, In: type[BaseModel], Out: type[BaseModel]) -> None:
    col = db[collection]

    @router.get(f"/{path}", response_model=list[Out], name=f"list_{path}")
    async def list_items():
        return await col.find({}, {"_id": 0}).to_list(2000)

    @router.post(f"/{path}", response_model=Out, name=f"create_{path}")
    async def create_item(body: In, user: dict = Depends(get_current_user)):  # type: ignore[valid-type]
        obj = Out(**body.model_dump())
        values = obj.model_dump()
        await col.insert_one(values)
        await _write_audit(user, "cadastro_criado", collection, obj.id, _record_label(values), {"depois": values})
        return obj

    @router.put(f"/{path}/{{item_id}}", response_model=Out, name=f"update_{path}")
    async def update_item(item_id: str, body: In, user: dict = Depends(get_current_user)):  # type: ignore[valid-type]
        before = await col.find_one({"id": item_id}, {"_id": 0})
        if not before:
            raise HTTPException(404, "não encontrado")
        values = body.model_dump()
        res = await col.update_one({"id": item_id}, {"$set": values})
        if res.matched_count == 0:
            raise HTTPException(404, "não encontrado")
        await _write_audit(
            user, "cadastro_atualizado", collection, item_id,
            _record_label(values), {"antes": before, "depois": values},
        )
        return Out(id=item_id, **values)

    @router.delete(f"/{path}/{{item_id}}", name=f"delete_{path}")
    async def delete_item(item_id: str, user: dict = Depends(get_current_user)):
        before = await col.find_one({"id": item_id}, {"_id": 0})
        if not before:
            raise HTTPException(404, "não encontrado")
        res = await col.delete_one({"id": item_id})
        if res.deleted_count == 0:
            raise HTTPException(404, "não encontrado")
        await _write_audit(
            user, "cadastro_excluido", collection, item_id,
            _record_label(before), {"antes": before},
        )
        return {"ok": True}


register_crud("guarnicoes", "guarnicoes", GuarnicaoIn, Guarnicao)
register_crud("viaturas", "viaturas", ViaturaIn, Viatura)
register_crud("policiais", "policiais", PolicialIn, Policial)
register_crud("hierarquia-policiais", "hierarquia_policiais", HierarquiaPolicialIn, HierarquiaPolicial)
register_crud("suspeitos", "suspeitos", SuspeitoIn, Suspeito)
register_crud("veiculos", "veiculos", VeiculoIn, Veiculo)
register_crud("tipos-ocorrencia", "tipos_ocorrencia", TipoOcorrenciaIn, TipoOcorrencia)
register_crud("materiais", "materiais", MaterialIn, Material)
register_crud("material-grupos", "material_grupos", MaterialGrupoIn, MaterialGrupo)
register_crud("situacoes-veiculo", "situacoes_veiculo", SituacaoIn, Situacao)


@router.get("/logs")
async def listar_logs(_: dict = Depends(require_admin), limit: int = Query(default=300, ge=1, le=1000)):
    # A lista não carrega o texto completo dos B.O; ele é buscado só ao abrir um item.
    return await db.audit_logs.find({}, {"_id": 0, "details": 0}).sort("created_at", -1).to_list(limit)


@router.get("/logs/{log_id}")
async def obter_log(log_id: str, _: dict = Depends(require_admin)):
    record = await db.audit_logs.find_one({"id": log_id}, {"_id": 0})
    if not record:
        raise HTTPException(404, "Log não encontrado")
    return record


@router.post("/bo/registrar")
async def registrar_bo(body: BoLogRequest, user: dict = Depends(get_current_user)):
    titulo = next((line.strip() for line in body.texto.splitlines() if line.strip()), "B.O")[:160]
    await _write_audit(
        user,
        "bo_gerado",
        "boletins",
        uuid.uuid4().hex,
        titulo,
        {"texto": body.texto, "origem": body.origem},
    )
    return {"ok": True}


# ---- IA ----
MODELO_HISTORICO = (
    "Durante o patrulhamento ostensivo, a equipe foi informada via COPOM sobre uma denúncia de furto qualificado "
    "na Avenida 23 de Maio, nas proximidades da Praça da Sé. No local, a guarnição identificou os envolvidos "
    "Luna Devil e Barbie Vasconcelos.\n\n"
    "Foi dada ordem de parada ao condutor, que não obedeceu, iniciando fuga em alta velocidade pelas vias da cidade. "
    "Durante o acompanhamento, o veículo capotou, e os ocupantes tentaram fugir a pé.\n\n"
    "A equipe realizou a captura dos envolvidos e os conduziu à delegacia para apresentação da ocorrência e adoção "
    "das providências cabíveis."
)

REGRAS_HISTORICO = (
    "Regras obrigatórias do HISTÓRICO DA OCORRÊNCIA: escreva em português do Brasil, com linguagem policial formal, "
    "natural e objetiva, em terceira pessoa e no pretérito. Narre os fatos em ordem cronológica, sem frases longas "
    "ou construções artificiais.\n\n"
    "FORMATAÇÃO OBRIGATÓRIA: produza de 2 a 3 parágrafos curtos, separados por uma linha em branco (duas quebras "
    "de linha). Nunca devolva todo o histórico em um único bloco. Organize assim: (1) acionamento/denúncia, local, "
    "guarnição e identificação dos envolvidos; (2) abordagem, ordem de parada, fuga e acontecimentos durante o "
    "acompanhamento; (3) captura, materiais apreendidos e encaminhamento/desfecho. Se algum bloco não tiver fatos, "
    "redistribua as informações sem criar acontecimentos.\n\n"
    "FIDELIDADE AOS FATOS: use somente o que foi informado. Não presuma denúncia via COPOM, atitude suspeita, "
    "fundada suspeita, resistência, uso de algemas, risco a pedestres, colisão, capotamento, apreensão de materiais "
    "ou condução à delegacia se isso não constar nos fatos. Quando uma informação estiver ausente ou marcada como "
    "NÃO, simplesmente omita-a; nunca escreva 'não houve' ou 'sem registro'. Não transforme possibilidade em certeza "
    "e não acrescente justificativas jurídicas.\n\n"
    "REDAÇÃO: prefira frases diretas, com sujeito claro e concordância correta no singular/plural. Use 'em alta "
    "velocidade' (nunca 'em alta contra a equipe'). Evite repetir 'posteriormente', 'na sequência' e 'durante o "
    "acompanhamento'. Preserve nomes, RGs, locais, placas, objetos e quantidades como fornecidos. Não invente dados. "
    "Retorne somente o texto, sem título, markdown, lista ou aspas.\n\n"
    f"MODELO DE ESTRUTURA (adapte e omita tudo que não estiver nos fatos):\n{MODELO_HISTORICO}"
)

SYSTEM_HISTORICO = (
    "Você redige o HISTÓRICO DA OCORRÊNCIA de Boletins de Ocorrência policiais de um servidor de roleplay "
    "(GTA RP). O resultado será inserido diretamente em um documento oficial do servidor. Siga rigorosamente "
    "a formatação em parágrafos e a fidelidade aos fatos. Retorne SOMENTE o texto do histórico.\n\n" + REGRAS_HISTORICO
)


_HISTORICO_ABBREVIATIONS = (
    "Av.", "R.", "Rod.", "Dr.", "Dra.", "Sr.", "Sra.", "Ten.", "Cap.", "Cel.", "Sgt.", "Maj.", "Prof.",
)


def _formatar_historico(value: str) -> str:
    """Normaliza o histórico e garante parágrafos quando a IA entrega um bloco único."""
    text = str(value or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return ""

    text = re.sub(r"^```(?:text|txt|markdown)?\s*|\s*```$", "", text, flags=re.IGNORECASE).strip()
    text = re.sub(r"^(?:HISTÓRICO(?: DA OCORRÊNCIA)?\s*:?\s*)", "", text, flags=re.IGNORECASE)
    text = re.sub(r"^[-*•]\s*", "", text)

    # Linhas simples são quebras visuais, não necessariamente parágrafos.
    paragraphs = [
        re.sub(r"\s*\n\s*", " ", part).strip()
        for part in re.split(r"\n\s*\n", text)
        if part.strip()
    ]
    if len(paragraphs) >= 2:
        return "\n\n".join(paragraphs)

    single = re.sub(r"\s+", " ", paragraphs[0] if paragraphs else text).strip()
    protected = single
    replacements: dict[str, str] = {}
    for index, abbreviation in enumerate(_HISTORICO_ABBREVIATIONS):
        token = f"__ABR{index}__"
        protected = re.sub(re.escape(abbreviation), token, protected, flags=re.IGNORECASE)
        replacements[token] = abbreviation

    sentences = [
        part.strip()
        for part in re.split(r"(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])", protected)
        if part.strip()
    ]
    restored = []
    for sentence in sentences:
        for token, abbreviation in replacements.items():
            sentence = sentence.replace(token, abbreviation)
        restored.append(sentence)

    # Com 3 ou 4 frases, divide em 2 parágrafos; com 5+, em 3.
    # Isso corrige modelos que ignoram a instrução e retornam um único bloco.
    if len(restored) <= 2:
        return " ".join(restored) or single

    group_count = 2 if len(restored) <= 4 else 3
    base, extra = divmod(len(restored), group_count)
    groups: list[str] = []
    cursor = 0
    for index in range(group_count):
        size = base + (1 if index < extra else 0)
        groups.append(" ".join(restored[cursor:cursor + size]))
        cursor += size
    return "\n\n".join(group for group in groups if group.strip())


DESFECHOS = [
    "Capturado e conduzido à delegacia",
    "Rendeu-se e foi conduzido à delegacia",
    "Ferido, encaminhado ao hospital e depois à delegacia",
    "Evadiu-se do local, não sendo localizado",
]


def _sim(v: bool) -> str:
    return "SIM" if v else "NÃO"


_GENAI_CLIENTS: dict[str, genai.Client] = {}
_CLOUDFLARE_CLIENT: httpx.AsyncClient | None = None


def _get_genai_client(api_key: str) -> genai.Client:
    client = _GENAI_CLIENTS.get(api_key)
    if client is None:
        client = genai.Client(api_key=api_key)
        _GENAI_CLIENTS[api_key] = client
    return client


def _get_cloudflare_client() -> httpx.AsyncClient:
    global _CLOUDFLARE_CLIENT
    if _CLOUDFLARE_CLIENT is None or _CLOUDFLARE_CLIENT.is_closed:
        _CLOUDFLARE_CLIENT = httpx.AsyncClient(
            timeout=httpx.Timeout(22.0, connect=5.0),
            limits=httpx.Limits(max_connections=10, max_keepalive_connections=5),
        )
    return _CLOUDFLARE_CLIENT


async def close_ai_client() -> None:
    global _CLOUDFLARE_CLIENT
    for client in list(_GENAI_CLIENTS.values()):
        try:
            await client.aio.aclose()
        except Exception:
            logger.exception("Falha ao encerrar cliente Gemini")
    _GENAI_CLIENTS.clear()
    if _CLOUDFLARE_CLIENT is not None:
        try:
            await _CLOUDFLARE_CLIENT.aclose()
        except Exception:
            logger.exception("Falha ao encerrar cliente Cloudflare Workers AI")
        _CLOUDFLARE_CLIENT = None


def _normalize_gemini_model(value: str | None) -> str | None:
    """Normaliza IDs e rejeita placeholders que podem ser colados no Render."""
    model = str(value or "").strip().strip('"\'')
    if model.startswith("models/"):
        model = model[len("models/"):]
    if not model:
        return None
    if model.casefold() in {
        "gemini_model", "$gemini_model", "${gemini_model}", "model",
        "model_name", "your_model", "your_model_id", "<gemini_model>", "<model>",
    } or any(char in model for char in ("$", "{", "}")):
        return None
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", model):
        return None
    return model


def _gemini_model_candidates() -> list[str]:
    """Modelo principal + fallbacks; nunca envia placeholders como IDs de modelo."""
    defaults = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-hydrogen"]
    configured_primary_raw = os.environ.get("GEMINI_MODEL", "")
    configured_primary = _normalize_gemini_model(configured_primary_raw)
    if configured_primary is None and configured_primary_raw.strip():
        logger.warning(
            "GEMINI_MODEL contém placeholder/valor inválido (%r); usando padrão %s",
            configured_primary_raw, defaults[0],
        )

    candidates: list[str] = [configured_primary or defaults[0]]
    fallback_raw = os.environ.get("GEMINI_FALLBACK_MODELS", "")
    for raw_model in fallback_raw.split(","):
        model = _normalize_gemini_model(raw_model)
        if model and model not in candidates:
            candidates.append(model)
        elif raw_model.strip() and model is None:
            logger.warning("Ignorando fallback Gemini inválido: %r", raw_model.strip())

    # Acrescenta os defaults para manter o failover mesmo quando a configuração
    # do Render está incompleta, contém placeholders ou lista modelos repetidos.
    for model in defaults:
        if model not in candidates:
            candidates.append(model)
    return candidates


def _is_gemini_model_name_error(exc: Exception) -> bool:
    message = str(exc).casefold()
    return any(token in message for token in (
        "unexpected model name format", "model name", "model not found",
        "unknown model", "invalid model", "model is not found",
        "not supported for generatecontent",
    ))


def _gemini_status_code(exc: Exception) -> int | None:
    """Normaliza os códigos de erro retornados pelas diferentes versões do SDK."""
    for attr in ("code", "status_code"):
        value = getattr(exc, attr, None)
        try:
            if value is not None:
                return int(value)
        except (TypeError, ValueError):
            pass
    status = str(getattr(exc, "status", "")).upper()
    if status in {"UNAVAILABLE", "SERVICE_UNAVAILABLE"}:
        return 503
    if status in {"RESOURCE_EXHAUSTED", "TOO_MANY_REQUESTS"}:
        return 429
    return None


async def _cloudflare_generate(system: str, text: str, *, json_mode: bool = False) -> str:
    """Gera texto pelo Workers AI; usa somente o modelo configurado na conta.

    A chamada só ocorre quando Account ID e API Token estiverem presentes.
    No plano Workers Free, o limite diário é imposto pela própria Cloudflare.
    """
    account_id = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    api_token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    model = os.environ.get("CLOUDFLARE_AI_MODEL", "@cf/zai-org/glm-4.7-flash").strip()

    if not account_id or not api_token:
        raise RuntimeError("Cloudflare não configurada: faltam CLOUDFLARE_ACCOUNT_ID e/ou CLOUDFLARE_API_TOKEN")
    if not re.fullmatch(r"[A-Fa-f0-9]{32}", account_id):
        raise RuntimeError("CLOUDFLARE_ACCOUNT_ID inválido: informe o Account ID de 32 caracteres")
    if not re.fullmatch(r"@cf/[A-Za-z0-9._/-]{3,160}", model) or ".." in model:
        raise RuntimeError("CLOUDFLARE_AI_MODEL inválido")

    # O GLM-4.7-Flash aceita response_format=json_object. Ainda validamos
    # a resposta no backend com _parse_json antes de usar qualquer dado.
    user_content = text
    if json_mode:
        user_content += "\n\nResponda exclusivamente com um objeto JSON válido. Não use markdown, cercas de código, comentários ou texto antes/depois do JSON."

    payload = {
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user_content},
        ],
        "temperature": 0.1 if json_mode else 0.2,
        # O GLM-4.7-Flash tem raciocínio habilitado por padrão. Para tarefas
        # objetivas, desligamos o pensamento interno e pedimos resposta direta.
        "reasoning_effort": None,
        "chat_template_kwargs": {
            "enable_thinking": False,
            "clear_thinking": True,
        },
        # Limites menores reduzem latência e mantêm espaço suficiente para
        # o JSON do BO e para um histórico de poucos parágrafos.
        "max_completion_tokens": 1600 if json_mode else 800,
        "stream": False,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}"
    response = await _get_cloudflare_client().post(
        url,
        headers={
            "Authorization": f"Bearer {api_token}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=httpx.Timeout(22.0, connect=5.0),
    )

    try:
        body = response.json()
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        body = {}

    if response.is_error or body.get("success") is False:
        errors = body.get("errors") or []
        detail = "; ".join(
            str(item.get("message") or item.get("code") or item)
            for item in errors[:2]
            if isinstance(item, dict)
        ) or response.text[:300]
        raise RuntimeError(f"Cloudflare Workers AI HTTP {response.status_code}: {detail[:500]}")

    result = body.get("result") or {}
    generated = result.get("response") if isinstance(result, dict) else None
    if not generated and isinstance(result, dict):
        # Compatibilidade com respostas no formato Chat Completions.
        choices = result.get("choices") or []
        if choices:
            generated = (choices[0].get("message") or {}).get("content")
    generated = str(generated or "").strip()
    if not generated:
        raise RuntimeError("Cloudflare Workers AI retornou uma resposta vazia ou em formato inesperado")
    return generated


async def _llm(system: str, text: str, *, json_mode: bool = False) -> str:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    cloudflare_account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    cloudflare_token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()

    # Reserva uma janela própria para a contingência. O Gemini continua sendo
    # prioritário; a Cloudflare só é chamada quando ele falha ou não está configurado.
    # Reserva uma janela curta para o Gemini e passa cedo à Cloudflare.
    # Os valores configurados no Render nunca podem elevar esses limites além
    # do teto, evitando que uma sequência de modelos ultrapasse o timeout HTTP.
    gemini_total_timeout = max(8, min(int(os.environ.get("GEMINI_TOTAL_TIMEOUT_SECONDS", "16")), 20))
    per_model_timeout = max(5, min(int(os.environ.get("GEMINI_TIMEOUT_SECONDS", "8")), 10))
    cf_timeout = max(8, min(int(os.environ.get("CLOUDFLARE_AI_TIMEOUT_SECONDS", "22")), 25))

    last_error: Exception | None = None
    last_status: int | None = None
    saw_timeout = False

    if api_key:
        # No máximo um modelo principal e um fallback Gemini. A contingência
        # Cloudflare deve ser acionada rapidamente se os dois estiverem lentos.
        all_models = _gemini_model_candidates()
        models = all_models[:2]
        if len(all_models) > len(models):
            logger.info(
                "Cadeia Gemini limitada a dois modelos por requisição; demais modelos ficam para configuração futura: %s",
                ", ".join(all_models[2:]),
            )
        client = _get_genai_client(api_key).aio
        config_args = {
            "system_instruction": system,
            "temperature": 0.2,
            "thinking_config": types.ThinkingConfig(thinking_level="LOW"),
        }
        if json_mode:
            config_args["response_mime_type"] = "application/json"
        config = types.GenerateContentConfig(**config_args)

        loop = asyncio.get_running_loop()
        deadline = loop.time() + gemini_total_timeout
        for index, model in enumerate(models):
            remaining = deadline - loop.time()
            if remaining <= 1:
                break
            timeout = min(per_model_timeout, remaining)
            try:
                response = await asyncio.wait_for(
                    client.models.generate_content(model=model, contents=text, config=config),
                    timeout=timeout,
                )
                result = (response.text or "").strip()
                if result:
                    if index:
                        logger.warning(
                            "Gemini respondeu usando modelo alternativo %s (principal: %s)",
                            model, models[0],
                        )
                    return result
                last_error = RuntimeError(f"O modelo {model} retornou resposta vazia")
                logger.warning("Gemini retornou resposta vazia (modelo %s); tentando alternativa", model)
            except asyncio.TimeoutError as exc:
                saw_timeout = True
                last_error = exc
                logger.warning("Timeout Gemini após %.1fs (modelo %s); tentando alternativa", timeout, model)
            except Exception as exc:
                status = _gemini_status_code(exc)
                last_error = exc
                last_status = status
                model_name_error = status == 400 and _is_gemini_model_name_error(exc)
                retryable = model_name_error or status in {400, 401, 403, 404, 408, 429, 500, 502, 503, 504} or status is None
                logger.warning(
                    "Gemini falhou (modelo %s, HTTP %s%s); %sCloudflare será considerada: %s",
                    model,
                    status or "erro de conexão",
                    ", ID de modelo inválido" if model_name_error else "",
                    "tentando próximo modelo; " if retryable else "",
                    str(exc)[:300],
                )
                # Problemas de autenticação/payload não melhoram trocando o modelo.
                # Ainda assim, a Cloudflare pode atuar como provedor independente.
                if status in {400, 401, 403} and not model_name_error:
                    break

            if index < len(models) - 1 and loop.time() < deadline - 1:
                await asyncio.sleep(min(0.35 * (2 ** index), 1.0))

        logger.warning(
            "Gemini indisponível após a cadeia de modelos (%s); verificando provedor alternativo Cloudflare",
            ", ".join(models),
        )
    else:
        logger.warning("GEMINI_API_KEY ausente; tentando diretamente Cloudflare Workers AI")

    if cloudflare_account and cloudflare_token:
        cf_started = asyncio.get_running_loop().time()
        try:
            result = await asyncio.wait_for(
                _cloudflare_generate(system, text, json_mode=json_mode),
                timeout=cf_timeout,
            )
            logger.warning(
                "Resposta gerada pela contingência Cloudflare Workers AI em %.2fs (modelo %s)",
                asyncio.get_running_loop().time() - cf_started,
                os.environ.get("CLOUDFLARE_AI_MODEL", "@cf/zai-org/glm-4.7-flash"),
            )
            return result
        except asyncio.TimeoutError as exc:
            last_error = exc
            elapsed = asyncio.get_running_loop().time() - cf_started
            logger.error(
                "Timeout Cloudflare Workers AI após %.1fs (limite %.1fs, modelo %s). O modelo não entregou resposta a tempo.",
                elapsed,
                cf_timeout,
                os.environ.get("CLOUDFLARE_AI_MODEL", "@cf/zai-org/glm-4.7-flash"),
            )
        except Exception as exc:
            last_error = exc
            status_match = re.search(r"HTTP (\d{3})", str(exc))
            cf_status = int(status_match.group(1)) if status_match else None
            if cf_status in {401, 403}:
                logger.error("Cloudflare Workers AI recusou a autenticação/permissão do token: %s", str(exc)[:400])
            elif cf_status == 429:
                logger.error(
                    "Cloudflare Workers AI atingiu limite diário gratuito ou limite temporário (HTTP 429): %s",
                    str(exc)[:400],
                )
            else:
                logger.exception("Falha na contingência Cloudflare Workers AI")
    elif not api_key:
        raise HTTPException(
            500,
            "Nenhuma IA configurada. Configure GEMINI_API_KEY ou CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no Render.",
        )
    else:
        logger.info("Cloudflare não configurada; mantendo apenas Gemini. Configure Account ID e API Token para ativar a contingência.")

    if saw_timeout and not (cloudflare_account and cloudflare_token):
        raise HTTPException(
            504,
            "A IA não respondeu dentro do limite de tempo. Configure a Cloudflare Workers AI como contingência ou tente novamente.",
        ) from last_error

    logger.error(
        "Todos os provedores de IA falharam (último erro/status Gemini %s): %s",
        last_status,
        str(last_error)[:500] if last_error else "sem resposta",
    )
    raise HTTPException(
        503,
        "Gemini e Cloudflare estão temporariamente indisponíveis. Confira as credenciais e a cota gratuita da Cloudflare, ou tente novamente em instantes.",
    ) from last_error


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
    text = await _llm(SYSTEM_HISTORICO, f"FATOS:\n{fatos}\n\nRedija o histórico em 2 ou 3 parágrafos, separados por uma linha em branco.")
    return HistoricoResponse(historico=_formatar_historico(text))


# ---- IA: preenchimento automático a partir do relato ----
SCHEMA_PREENCHER = """{
  "guarnicao_id": "<id da lista GUARNIÇÕES ou vazio>",
  "viatura": {"id": "<id existente ou vazio>", "prefixo": "<prefixo se nova>", "tipo": "carro|moto"},
  "tipo": {"id": "<id existente ou vazio>", "nome": "<nome se novo>"},
  "local": "<local dos fatos>",
  "equipe": {
    "encarregado": {"id": "", "nome": "", "patente": ""},
    "r2": {"id": "", "nome": "", "patente": ""},
    "aux3": {"id": "", "nome": "", "patente": ""},
    "aux4": {"id": "", "nome": "", "patente": ""},
    "aux5": {"id": "", "nome": "", "patente": ""}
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
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.IGNORECASE)
    decoder = json.JSONDecoder()
    for index, char in enumerate(cleaned):
        if char == "{":
            try:
                value, _ = decoder.raw_decode(cleaned[index:])
                if isinstance(value, dict):
                    return value
            except json.JSONDecodeError:
                continue
    raise HTTPException(502, "A IA não conseguiu estruturar os dados. Tente novamente.")


def _norm(value: str) -> str:
    # Remove ordinal/degree symbols before transliteration: NFKD converts º to "o".
    value = str(value).replace("º", "").replace("°", "")
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", " ", value.casefold()).strip()


async def _ensure(
    col: str,
    ref: dict | None,
    model: type[BaseModel],
    data: dict,
    key: str,
    label: str,
    criados: list[str],
    existing: list[dict] | None = None,
    user: dict | None = None,
) -> str:
    """Resolve pelo id/nome usando o cadastro já carregado; consulta o banco só se necessário."""
    ref = ref or {}
    docs = existing if existing is not None else []
    rid = str(ref.get("id") or "")
    if rid:
        found_by_id = next((doc for doc in docs if doc.get("id") == rid), None)
        if found_by_id:
            return rid
        if existing is None and await db[col].find_one({"id": rid}, {"_id": 0}):
            return rid

    name = str(data.get(key) or "").strip()
    if not name:
        return ""
    normalized = _norm(name)
    found = next((doc for doc in docs if _norm(str(doc.get(key) or "")) == normalized), None)
    if found:
        return str(found["id"])
    if existing is None:
        found_doc = await db[col].find_one({key: {"$regex": f"^{re.escape(name)}$", "$options": "i"}}, {"_id": 0})
        if found_doc:
            return str(found_doc["id"])

    obj = model(**data)
    values = obj.model_dump()
    await db[col].insert_one(values)
    if existing is not None:
        existing.append(values)
    criados.append(f"{label}: {name}")
    if user is not None:
        await _write_audit(user, "cadastro_criado", col, obj.id, name, {"depois": values})  # type: ignore[attr-defined]
    return obj.id  # type: ignore[attr-defined]


def _fmt(docs: list[dict], fields: list[str]) -> str:
    return "\n".join(" | ".join(str(d.get(f, "")) for f in ["id", *fields]) for d in docs) or "(vazio)"


def _relevant_docs(docs: list[dict], query: str, fields: list[str], limit: int) -> list[dict]:
    if len(docs) <= limit:
        return docs
    query_norm = _norm(query)
    query_tokens = {t for t in query_norm.split() if len(t) > 2}
    scored: list[tuple[int, int, dict]] = []
    for index, doc in enumerate(docs):
        haystack = _norm(" ".join(str(doc.get(field, "")) for field in fields))
        tokens = set(haystack.split())
        score = len(query_tokens & tokens)
        if haystack and haystack in query_norm:
            score += 8
        elif any(token and token in query_norm for token in tokens if len(token) > 3):
            score += 2
        if score:
            scored.append((score, -index, doc))
    scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
    # Não completa a lista com cadastros sem relação com o relato: isso só aumenta
    # tokens e pode induzir a IA a escolher registros incorretos.
    return [doc for _, _, doc in scored[:limit]]


@router.post("/bo/preencher", response_model=PreencherResponse)
async def preencher_bo(req: PreencherRequest, user: dict = Depends(get_current_user)):
    proj = {"_id": 0}
    # Leituras independentes em paralelo reduzem a espera no banco.
    guarn, viat, pols, susp, veics, tipos, mats, grupo_docs, sits = await asyncio.gather(
        db.guarnicoes.find({}, proj).to_list(2000),
        db.viaturas.find({}, proj).to_list(2000),
        db.policiais.find({}, proj).to_list(2000),
        db.suspeitos.find({}, proj).to_list(3000),
        db.veiculos.find({}, proj).to_list(3000),
        db.tipos_ocorrencia.find({}, proj).to_list(1500),
        db.materiais.find({}, proj).to_list(1500),
        db.material_grupos.find({}, proj).to_list(500),
        db.situacoes_veiculo.find({}, proj).to_list(300),
    )
    guarn_ctx = _relevant_docs(guarn, req.relato, ["nome", "corporacao"], 120)
    viat_ctx = _relevant_docs(viat, req.relato, ["prefixo", "modelo", "placa"], 120)
    pols_ctx = _relevant_docs(pols, req.relato, ["nome", "patente", "id_rp"], 160)
    susp_ctx = _relevant_docs(susp, req.relato, ["nome", "rg"], 120)
    veics_ctx = _relevant_docs(veics, req.relato, ["modelo", "cor", "placa"], 120)
    tipos_ctx = _relevant_docs(tipos, req.relato, ["nome"], 100)
    mats_ctx = _relevant_docs(mats, req.relato, ["nome"], 100)
    sits_ctx = _relevant_docs(sits, req.relato, ["nome"], 60)
    grupos = {g["id"]: g["nome"] for g in grupo_docs}
    mats_for_context = [dict(m, grupo=grupos.get(m.get("grupo_id", ""), "item único")) for m in mats_ctx]

    contexto = (
        f"GUARNIÇÕES (id | nome | corporação):\n{_fmt(guarn_ctx, ['nome', 'corporacao'])}\n\n"
        f"VIATURAS (id | prefixo | guarnicao_id | tipo):\n{_fmt(viat_ctx, ['prefixo', 'guarnicao_id', 'tipo'])}\n\n"
        f"POLICIAIS (id | patente | nome | id_rp | guarnicao_id):\n{_fmt(pols_ctx, ['patente', 'nome', 'id_rp', 'guarnicao_id'])}\n\n"
        f"SUSPEITOS (id | nome | rg):\n{_fmt(susp_ctx, ['nome', 'rg'])}\n\n"
        f"VEÍCULOS (id | suspeito_id | modelo | cor | placa):\n{_fmt(veics_ctx, ['suspeito_id', 'modelo', 'cor', 'placa'])}\n\n"
        f"TIPOS DE OCORRÊNCIA (id | nome):\n{_fmt(tipos_ctx, ['nome'])}\n\n"
        f"MATERIAIS (id | nome | grupo):\n{_fmt(mats_for_context, ['nome', 'grupo'])}\n\n"
        f"SITUAÇÕES DO VEÍCULO (id | nome):\n{_fmt(sits_ctx, ['nome'])}\n\n"
        "CÓDIGO PENAL (art | crime | detalhes):\n"
        + "\n".join(f"{a['art']} | {a['crime']} | {a['detalhes']}" for a in PENAL_CODE)
        + "\n\nDESFECHOS:\n" + "\n".join(DESFECHOS)
    )
    system = (
        "Preencha um B.O de GTA RP usando exclusivamente os fatos do relato. Use ids existentes dos cadastros "
        "quando houver correspondência; crie itens apenas quando não houver. Enquadre somente artigos que tenham "
        "relação clara com os fatos. Campos não informados ficam vazios. 'viatura' é a viatura policial; "
        "'veiculo', 'veiculo_situacao' e 'tipo_veiculo' são apenas do suspeito. Nunca copie dados da viatura "
        "para o veículo do suspeito. Nos policiais, separe patente e nome de guerra, sem repetir a patente no nome. "
        "Retorne SOMENTE JSON válido, sem markdown, seguindo exatamente esta estrutura:\n"
        + SCHEMA_PREENCHER + "\n\n" + REGRAS_HISTORICO
    )
    prompt = f"CADASTROS:\n{contexto}\n\nRELATO DO POLICIAL:\n{req.relato}"
    resposta = await _llm(system, prompt, json_mode=True)
    try:
        data = _parse_json(resposta)
    except HTTPException:
        # Recupera respostas malformadas sem exigir que o usuário envie o relato novamente.
        logger.warning("Gemini retornou JSON inválido no preenchimento; tentando uma nova geração")
        data = _parse_json(await _llm(
            system + "\nIMPORTANTE: responda com um único objeto JSON válido, sem nenhum texto antes ou depois.",
            prompt,
            json_mode=True,
        ))

    criados: list[str] = []
    out = PreencherResponse()
    gids = {g["id"] for g in guarn}
    out.guarnicao_id = data.get("guarnicao_id") if data.get("guarnicao_id") in gids else ""
    selected_garrison = next((g for g in guarn if g.get("id") == out.guarnicao_id), None)

    # A equipe segue a unidade selecionada; as três unidades especiais aceitam
    # policiais de todas as guarnições da mesma corporação.
    police_garrison_ids: set[str] | None = None
    if selected_garrison:
        special_units = {("PM", "dejem pm"), ("PC", "decap"), ("GCM", "ronda cidada")}
        if (selected_garrison.get("corporacao"), _norm(selected_garrison.get("nome", ""))) in special_units:
            police_garrison_ids = {g["id"] for g in guarn if g.get("corporacao") == selected_garrison.get("corporacao")}
        else:
            police_garrison_ids = {out.guarnicao_id}
    policiais_permitidos = [p for p in pols if police_garrison_ids is None or p.get("guarnicao_id", "") in police_garrison_ids]

    v = data.get("viatura") or {}
    enforce_vehicle_garrison = bool(selected_garrison)
    vehicle_garrison_id = out.guarnicao_id
    if selected_garrison and selected_garrison.get("corporacao") == "PM" and _norm(selected_garrison.get("nome", "")) == "dejem pm":
        garrison_49 = next((g for g in guarn if g.get("corporacao") == "PM" and _norm(g.get("nome", "")) == "49 bpm m"), None)
        vehicle_garrison_id = garrison_49.get("id", "") if garrison_49 else ""

    if enforce_vehicle_garrison:
        # Não deixa o preenchimento automático burlar a mesma regra aplicada no seletor.
        chosen_vehicle = next((doc for doc in viat if (
            (v.get("id") and doc.get("id") == v.get("id")) or
            (v.get("prefixo") and _norm(doc.get("prefixo", "")) == _norm(v.get("prefixo", "")))
        )), None)
        if chosen_vehicle and chosen_vehicle.get("guarnicao_id", "") != vehicle_garrison_id:
            v = {}
        viaturas_permitidas = [doc for doc in viat if doc.get("guarnicao_id", "") == vehicle_garrison_id] if vehicle_garrison_id else []
    else:
        viaturas_permitidas = viat

    out.viatura_id = (
        await _ensure(
            "viaturas", v, Viatura,
            {"prefixo": v.get("prefixo", ""), "guarnicao_id": vehicle_garrison_id if enforce_vehicle_garrison else out.guarnicao_id,
             "tipo": "moto" if v.get("tipo") == "moto" else "carro"},
            "prefixo", "Viatura", criados, viaturas_permitidas, user,
        ) if not (enforce_vehicle_garrison and not vehicle_garrison_id) else ""
    )
    t = data.get("tipo") or {}
    out.tipo_id = await _ensure(
        "tipos_ocorrencia", t, TipoOcorrencia, {"nome": t.get("nome", "")}, "nome",
        "Tipo de ocorrência", criados, tipos, user,
    )
    out.local = str(data.get("local") or "")

    equipe = data.get("equipe") or {}
    for k in ("encarregado", "r2", "aux3", "aux4", "aux5"):
        p = dict(equipe.get(k) or {})
        pat, nome = str(p.get("patente") or "").strip(), str(p.get("nome") or "").strip()
        if pat and nome.lower().startswith(pat.lower() + " "):
            p["nome"] = nome[len(pat):].strip()
        existing_police = next((person for person in pols if (
            (p.get("id") and person.get("id") == p.get("id")) or
            (p.get("nome") and _norm(person.get("nome", "")) == _norm(p.get("nome", "")))
        )), None)
        if existing_police and police_garrison_ids is not None and existing_police.get("guarnicao_id", "") not in police_garrison_ids:
            p = {}
        pid = await _ensure(
            "policiais", p, Policial,
            {"nome": p.get("nome", ""), "patente": p.get("patente", ""), "guarnicao_id": out.guarnicao_id},
            "nome", "Policial", criados, policiais_permitidos, user,
        )
        setattr(out, k, pid)

    for e in data.get("envolvidos") or []:
        sid = await _ensure(
            "suspeitos", e, Suspeito, {"nome": e.get("nome", ""), "rg": e.get("rg", "")},
            "nome", "Suspeito", criados, susp, user,
        )
        if sid and sid not in out.suspeito_ids:
            out.suspeito_ids.append(sid)

    ve = data.get("veiculo") or {}
    vtr_doc = next((x for x in viat if x["id"] == out.viatura_id), None) or {}
    vtr_vals = {str(vtr_doc.get(k, "")).strip().lower() for k in ("prefixo", "modelo", "placa")} - {""}
    if {str(ve.get(k, "")).strip().lower() for k in ("modelo", "placa")} & vtr_vals:
        ve = {}
    out.veiculo_id = await _ensure(
        "veiculos", ve, Veiculo,
        {"modelo": ve.get("modelo", ""), "cor": ve.get("cor", ""), "placa": ve.get("placa", ""),
         "suspeito_id": out.suspeito_ids[0] if out.suspeito_ids else ""},
        "modelo", "Veículo", criados, veics, user,
    )
    sv = data.get("veiculo_situacao") or {}
    if isinstance(sv, str):
        sv = {"nome": sv}
    out.veiculo_situacao_id = (
        await _ensure("situacoes_veiculo", sv, Situacao, {"nome": sv.get("nome", "")}, "nome",
                      "Situação", criados, sits, user)
        if out.veiculo_id else ""
    )

    for m in data.get("materiais") or []:
        mid = await _ensure(
            "materiais", m, Material, {"nome": m.get("nome", "")}, "nome", "Material", criados, mats, user,
        )
        if mid:
            out.materiais.append(MaterialQtd(material_id=mid, qtd=str(m.get("qtd") or "")))

    arts = {a["art"] for a in PENAL_CODE}
    out.artigos = [str(a) for a in data.get("artigos") or [] if str(a) in arts]
    try:
        out.flags = Flags(**(data.get("flags") or {}))
    except Exception:
        out.flags = Flags()
    out.tipo_veiculo = str(data.get("tipo_veiculo") or "")
    if any(value in out.tipo_veiculo.lower() for value in vtr_vals):
        out.tipo_veiculo = ""
    out.desfecho = str(data.get("desfecho") or "")
    out.historico = _formatar_historico(str(data.get("historico") or ""))
    out.criados = criados
    return out
