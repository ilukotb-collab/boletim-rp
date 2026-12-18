from typing import Literal
from pydantic import BaseModel, Field

Role = Literal["admin", "policial"]


class LoginRequest(BaseModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class Usuario(BaseModel):
    """Forma pública do usuário (nunca inclui o hash da senha)."""
    id: str
    username: str
    nome: str = ""
    role: Role = "policial"
    ativo: bool = True


class UsuarioCreate(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9._-]+$")
    password: str = Field(min_length=6)
    nome: str = ""
    role: Role = "policial"


class UsuarioUpdate(BaseModel):
    nome: str = ""
    role: Role = "policial"
    ativo: bool = True
    password: str = ""  # vazio = não altera


class SenhaChange(BaseModel):
    atual: str = Field(min_length=1)
    nova: str = Field(min_length=6)


class CadastroSolicitacaoRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9._-]+$")
    password: str = Field(min_length=6, max_length=128)
    nome: str = Field(min_length=2, max_length=100)
