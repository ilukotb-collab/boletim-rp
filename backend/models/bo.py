import uuid
from pydantic import BaseModel, Field


class Artigo(BaseModel):
    art: str
    crime: str
    multa: float
    pena: int
    fianca: bool
    detalhes: str


class Agora(BaseModel):
    data: str
    hora: str


# ---- Cadastros ----
class ViaturaIn(BaseModel):
    prefixo: str = Field(min_length=1)
    modelo: str = ""
    placa: str = ""


class Viatura(ViaturaIn):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))


class PolicialIn(BaseModel):
    nome: str = Field(min_length=1)
    patente: str = ""
    id_rp: str = ""


class Policial(PolicialIn):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))


class SuspeitoIn(BaseModel):
    nome: str = Field(min_length=1)
    rg: str = ""
    veiculo_modelo: str = ""
    veiculo_cor: str = ""
    veiculo_placa: str = ""


class Suspeito(SuspeitoIn):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))


# ---- IA ----
class HistoricoRequest(BaseModel):
    tipo_ocorrencia: str = ""
    local_denuncia: str = ""
    tipo_veiculo: str = ""
    envolvidos: str = ""
    ordem_parada_desobedecida: bool = False
    fuga_veiculo: bool = False
    direcao_perigosa: bool = False
    colisoes: bool = False
    capotou: bool = False
    fuga_a_pe: bool = False
    resistencia: bool = False
    disparos: bool = False
    desfecho: str = ""
    materiais: str = ""
    artigos: list[str] = []
    fatos_livres: str = ""


class HistoricoResponse(BaseModel):
    historico: str
