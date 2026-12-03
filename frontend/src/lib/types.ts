// Mirrors backend/models/bo.py — keep in sync.
export interface Artigo {
  art: string;
  crime: string;
  multa: number;
  pena: number;
  fianca: boolean;
  detalhes: string;
}

export interface Agora {
  data: string;
  hora: string;
}

// `type` (not interface) so they are assignable to Record<string, string> in the generic registry UI.
export type Viatura = { id: string; prefixo: string; modelo: string; placa: string };
export type Policial = { id: string; nome: string; patente: string; id_rp: string };
export type Suspeito = {
  id: string;
  nome: string;
  rg: string;
  veiculo_modelo: string;
  veiculo_cor: string;
  veiculo_placa: string;
};

export interface HistoricoRequest {
  tipo_ocorrencia: string;
  local_denuncia: string;
  tipo_veiculo: string;
  envolvidos: string;
  ordem_parada_desobedecida: boolean;
  fuga_veiculo: boolean;
  direcao_perigosa: boolean;
  colisoes: boolean;
  capotou: boolean;
  fuga_a_pe: boolean;
  resistencia: boolean;
  disparos: boolean;
  desfecho: string;
  materiais: string;
  artigos: string[];
  fatos_livres: string;
}

export interface HistoricoResponse {
  historico: string;
}
