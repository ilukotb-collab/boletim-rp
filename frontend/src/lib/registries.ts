import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";

export type RegKey =
  | "guarnicoes" | "viaturas" | "policiais" | "suspeitos" | "veiculos" | "tipos-ocorrencia" | "materiais";

export type Item = Record<string, string> & { id: string };

export interface FieldDef {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: { value: string; label: string }[]; // select estático
  ref?: RegKey; // select de outro cadastro
  default?: string;
}

export interface RegistryConfig {
  key: RegKey;
  title: string;
  singular: string;
  fields: FieldDef[];
  label: (it: Item) => string;
}

export const CORPORACOES = [
  { value: "PM", label: "Polícia Militar (BOPM)" },
  { value: "PC", label: "Polícia Civil (BOPC)" },
  { value: "GCM", label: "Guarda Civil Municipal (BOGCM)" },
];

export const SIGLA: Record<string, string> = { PM: "BOPM", PC: "BOPC", GCM: "BOGCM" };

export const REGISTRIES: Record<RegKey, RegistryConfig> = {
  guarnicoes: {
    key: "guarnicoes",
    title: "Guarnições",
    singular: "guarnição",
    fields: [
      { key: "nome", label: "Nome", placeholder: "3º BPChq — Humaitá", required: true },
      { key: "corporacao", label: "Corporação", options: CORPORACOES, default: "PM" },
    ],
    label: (g) => `${g.corporacao} · ${g.nome}`,
  },
  viaturas: {
    key: "viaturas",
    title: "Viaturas",
    singular: "viatura",
    fields: [
      { key: "prefixo", label: "Prefixo", placeholder: "M-3021", required: true },
      { key: "guarnicao_id", label: "Guarnição", ref: "guarnicoes" },
      {
        key: "tipo", label: "Tipo", default: "carro",
        options: [{ value: "carro", label: "Carro" }, { value: "moto", label: "Moto" }],
      },
      { key: "modelo", label: "Modelo", placeholder: "Trailblazer / XRE 300" },
      { key: "placa", label: "Placa", placeholder: "PM3021" },
    ],
    label: (v) => `${v.prefixo}${v.tipo === "moto" ? " (Moto)" : ""}${v.modelo ? ` · ${v.modelo}` : ""}`,
  },
  policiais: {
    key: "policiais",
    title: "Policiais",
    singular: "policial",
    fields: [
      { key: "nome", label: "Nome de guerra", placeholder: "Silva", required: true },
      { key: "patente", label: "Patente", placeholder: "Sd PM" },
      { key: "id_rp", label: "ID", placeholder: "1234" },
    ],
    label: (p) => `${p.patente ? `${p.patente} ` : ""}${p.nome}${p.id_rp ? ` | ID ${p.id_rp}` : ""}`,
  },
  suspeitos: {
    key: "suspeitos",
    title: "Suspeitos",
    singular: "suspeito",
    fields: [
      { key: "nome", label: "Nome", placeholder: "João da Silva", required: true },
      { key: "rg", label: "RG / ID", placeholder: "5521" },
    ],
    label: (s) => `${s.nome}${s.rg ? ` · RG ${s.rg}` : ""}`,
  },
  veiculos: {
    key: "veiculos",
    title: "Veículos",
    singular: "veículo",
    fields: [
      { key: "modelo", label: "Modelo", placeholder: "Sultan", required: true },
      { key: "suspeito_id", label: "Proprietário (suspeito)", ref: "suspeitos" },
      { key: "cor", label: "Cor", placeholder: "Preto" },
      { key: "placa", label: "Placa", placeholder: "ABC1234" },
    ],
    label: (v) => [v.modelo, v.cor, v.placa].filter(Boolean).join(" · "),
  },
  "tipos-ocorrencia": {
    key: "tipos-ocorrencia",
    title: "Tipos de ocorrência",
    singular: "tipo de ocorrência",
    fields: [{ key: "nome", label: "Nome", placeholder: "Furto Qualificado", required: true }],
    label: (t) => t.nome,
  },
  materiais: {
    key: "materiais",
    title: "Materiais",
    singular: "material",
    fields: [{ key: "nome", label: "Nome", placeholder: "Pistola", required: true }],
    label: (m) => m.nome,
  },
};

export function useRegistry<T extends Item = Item>(key: RegKey) {
  return useQuery({ queryKey: [key], queryFn: () => apiGet<T[]>(`/${key}`) });
}
