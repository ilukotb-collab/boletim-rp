import uuid
from typing import Literal
from pydantic import BaseModel, Field


def _id() -> str:
    return str(uuid.uuid4())


class Artigo(BaseModel):
    art: str = Field(min_length=1, max_length=24)
    crime: str = Field(min_length=1, max_length=180)
    multa: float = 0
    pena: int = 0
    fianca: bool = False
    detalhes: str = ""


class CodigoPenalGrupoIn(BaseModel):
    nome: str = Field(min_length=2, max_length=80)
    artigos: list[Artigo] = Field(default_factory=list)


class CodigoPenalGrupo(CodigoPenalGrupoIn):
    id: str = Field(default_factory=_id)


class CodigoPenalImportRequest(BaseModel):
    texto: str = Field(min_length=5, max_length=100000)
    substituir: bool = False


class Agora(BaseModel):
    data: str
    hora: str


# ---- Cadastros ----
class GuarnicaoIn(BaseModel):
    nome: str = Field(min_length=1)
    corporacao: Literal["PM", "PC", "GCM"] = "PM"


class Guarnicao(GuarnicaoIn):
    id: str = Field(default_factory=_id)


class ViaturaIn(BaseModel):
    prefixo: str = Field(min_length=1)
    cidade_id: str = ""
    guarnicao_id: str = ""
    tipo: Literal["carro", "moto"] = "carro"
    modelo: str = ""
    placa: str = ""


class Viatura(ViaturaIn):
    id: str = Field(default_factory=_id)


class PolicialIn(BaseModel):
    nome: str = Field(min_length=1)
    cidade_id: str = ""
    patente: str = ""
    id_rp: str = ""
    guarnicao_id: str = ""


class Policial(PolicialIn):
    id: str = Field(default_factory=_id)


class HierarquiaPolicialIn(BaseModel):
    nome: str = Field(min_length=1, max_length=100)
    corporacao: Literal["PM", "PC", "GCM"]
    grupo: str = "Hierarquia"
    ordem: int = 0


class HierarquiaPolicial(HierarquiaPolicialIn):
    id: str = Field(default_factory=_id)


class SuspeitoIn(BaseModel):
    nome: str = Field(min_length=1)
    cidade_id: str = ""
    rg: str = ""


class Suspeito(SuspeitoIn):
    id: str = Field(default_factory=_id)


class VeiculoIn(BaseModel):
    modelo: str = Field(min_length=1)
    cidade_id: str = ""
    suspeito_id: str = ""
    cor: str = ""
    placa: str = ""


class Veiculo(VeiculoIn):
    id: str = Field(default_factory=_id)


class TipoOcorrenciaIn(BaseModel):
    nome: str = Field(min_length=1)


class TipoOcorrencia(TipoOcorrenciaIn):
    id: str = Field(default_factory=_id)


class MaterialGrupoIn(BaseModel):
    nome: str = Field(min_length=1)


class MaterialGrupo(MaterialGrupoIn):
    id: str = Field(default_factory=_id)


class SituacaoIn(BaseModel):
    nome: str = Field(min_length=1)


class Situacao(SituacaoIn):
    id: str = Field(default_factory=_id)


class MaterialIn(BaseModel):
    nome: str = Field(min_length=1)
    grupo_id: str = ""  # vazio = item único


class Material(MaterialIn):
    id: str = Field(default_factory=_id)


# ---- IA ----
class Flags(BaseModel):
    ordem_parada_desobedecida: bool = False
    fuga_veiculo: bool = False
    direcao_perigosa: bool = False
    colisoes: bool = False
    capotou: bool = False
    fuga_a_pe: bool = False
    resistencia: bool = False
    disparos: bool = False


class HistoricoRequest(Flags):
    grupo_id: str = ""
    guarnicao: str = ""
    tipo_ocorrencia: str = ""
    local_denuncia: str = ""
    tipo_veiculo: str = ""
    envolvidos: str = ""
    desfecho: str = ""
    materiais: str = ""
    artigos: list[str] = Field(default_factory=list)
    fatos_livres: str = ""


class HistoricoResponse(BaseModel):
    historico: str


class PreencherRequest(BaseModel):
    relato: str = Field(min_length=3, max_length=15000)
    grupo_id: str = ""


class BoLogRequest(BaseModel):
    texto: str = Field(min_length=1, max_length=50000)
    origem: Literal["copiado", "baixado"] = "copiado"
    cidade_id: str = Field(default="", max_length=80)
    tipo_ocorrencia: str = Field(default="", max_length=120)
    guarnicao: str = Field(default="", max_length=120)
    viatura: str = Field(default="", max_length=60)


class MaterialQtd(BaseModel):
    material_id: str
    qtd: str = ""


class ArtigoJustificativa(BaseModel):
    art: str
    crime: str
    justificativa: str


class PreencherResponse(BaseModel):
    guarnicao_id: str = ""
    viatura_id: str = ""
    tipo_id: str = ""
    local: str = ""
    encarregado: str = ""
    r2: str = ""
    aux3: str = ""
    aux4: str = ""
    aux5: str = ""
    suspeito_ids: list[str] = Field(default_factory=list)
    veiculo_id: str = ""
    veiculo_situacao_id: str = ""
    materiais: list[MaterialQtd] = Field(default_factory=list)
    artigos: list[str] = Field(default_factory=list)
    artigos_justificativas: list[ArtigoJustificativa] = Field(default_factory=list)
    revisao_penal: Literal["revisada", "sem_artigos", "indisponivel"] = "sem_artigos"
    flags: Flags = Field(default_factory=Flags)
    tipo_veiculo: str = ""
    desfecho: str = ""
    historico: str = ""
    criados: list[str] = Field(default_factory=list)
