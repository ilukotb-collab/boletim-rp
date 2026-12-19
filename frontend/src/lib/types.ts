// Mirrors backend/models/bo.py — keep in sync.
export interface Artigo {
  art: string;
  crime: string;
  multa: number;
  pena: number;
  fianca: boolean;
  detalhes: string;
}

export interface CodigoPenalGrupo {
  id: string;
  nome: string;
  artigos: Artigo[];
}

export interface Agora {
  data: string;
  hora: string;
}

// `type` (not interface) so they are assignable to Record<string, string> in the generic registry UI.
export type Guarnicao = { id: string; nome: string; corporacao: "PM" | "PC" | "GCM" };
export type Viatura = { id: string; cidade_id?: string; prefixo: string; guarnicao_id: string; tipo: "carro" | "moto"; modelo: string; placa: string };
export type Policial = { id: string; cidade_id?: string; nome: string; patente: string; id_rp: string; guarnicao_id: string };
export type Suspeito = { id: string; cidade_id?: string; nome: string; rg: string };
export type Veiculo = { id: string; cidade_id?: string; modelo: string; suspeito_id: string; cor: string; placa: string };
export type TipoOcorrencia = { id: string; nome: string };
export type Material = { id: string; nome: string; grupo_id: string };
export type MaterialGrupo = { id: string; nome: string };
export type Situacao = { id: string; nome: string };

export interface Flags {
  ordem_parada_desobedecida: boolean;
  fuga_veiculo: boolean;
  direcao_perigosa: boolean;
  colisoes: boolean;
  capotou: boolean;
  fuga_a_pe: boolean;
  resistencia: boolean;
  disparos: boolean;
}

export interface HistoricoRequest extends Flags {
  grupo_id: string;
  guarnicao: string;
  tipo_ocorrencia: string;
  local_denuncia: string;
  tipo_veiculo: string;
  envolvidos: string;
  desfecho: string;
  materiais: string;
  artigos: string[];
  fatos_livres: string;
}

export interface HistoricoResponse {
  historico: string;
}

export interface PreencherRequest {
  relato: string;
  grupo_id: string;
}

export interface MaterialQtd {
  material_id: string;
  qtd: string;
}

export interface ArtigoJustificativa {
  art: string;
  crime: string;
  justificativa: string;
}

export interface PreencherResponse {
  guarnicao_id: string;
  viatura_id: string;
  tipo_id: string;
  local: string;
  encarregado: string;
  r2: string;
  aux3: string;
  aux4: string;
  aux5: string;
  suspeito_ids: string[];
  veiculo_id: string;
  veiculo_situacao_id: string;
  materiais: MaterialQtd[];
  artigos: string[];
  artigos_justificativas: ArtigoJustificativa[];
  revisao_penal: "revisada" | "sem_artigos" | "indisponivel";
  flags: Flags;
  tipo_veiculo: string;
  desfecho: string;
  historico: string;
  criados: string[];
}
