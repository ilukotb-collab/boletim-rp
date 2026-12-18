import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { useActiveCity } from "@/lib/city";

export type RegKey =
  | "guarnicoes" | "viaturas" | "policiais" | "suspeitos" | "veiculos" | "situacoes-veiculo"
  | "tipos-ocorrencia" | "materiais" | "material-grupos" | "hierarquia-policiais";

export type Item = Record<string, string> & { id: string };

export interface FieldDef {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: { value: string; label: string }[]; // select estático
  ref?: RegKey; // select de outro cadastro
  hierarchy?: boolean; // seleção de patente/classe/cargo por corporação
  default?: string;
}

export interface RegistryConfig {
  key: RegKey;
  title: string;
  singular: string;
  fields: FieldDef[];
  label: (it: Item) => string;
  /** agrupa as opções do select por um campo que referencia outro cadastro */
  groupBy?: { key: string; reg: RegKey; noneLabel: string };
  scope: "city" | "global";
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
    scope: "global",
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
    scope: "city",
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
    scope: "city",
    singular: "policial",
    fields: [
      { key: "nome", label: "Nome de guerra", placeholder: "Silva", required: true },
      { key: "guarnicao_id", label: "Guarnição", ref: "guarnicoes" },
      { key: "patente", label: "Patente / classe / cargo", hierarchy: true },
      { key: "id_rp", label: "ID / RG funcional", placeholder: "1234" },
    ],
    label: (p) => `${p.patente ? `${p.patente} ` : ""}${p.nome}${p.id_rp ? ` | ID ${p.id_rp}` : ""}`,
  },
  suspeitos: {
    key: "suspeitos",
    title: "Suspeitos",
    scope: "city",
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
    scope: "city",
    singular: "veículo",
    fields: [
      { key: "modelo", label: "Modelo", placeholder: "Sultan", required: true },
      { key: "suspeito_id", label: "Proprietário (suspeito)", ref: "suspeitos" },
      { key: "cor", label: "Cor", placeholder: "Preto" },
      { key: "placa", label: "Placa", placeholder: "ABC1234" },
    ],
    label: (v) => [v.modelo, v.cor, v.placa].filter(Boolean).join(" · "),
  },
  "situacoes-veiculo": {
    key: "situacoes-veiculo",
    title: "Situações do veículo",
    scope: "global",
    singular: "situação",
    fields: [{ key: "nome", label: "Nome", placeholder: "Apreendido", required: true }],
    label: (s) => s.nome,
  },
  "tipos-ocorrencia": {
    key: "tipos-ocorrencia",
    title: "Tipos de ocorrência",
    scope: "global",
    singular: "tipo de ocorrência",
    fields: [{ key: "nome", label: "Nome", placeholder: "Furto Qualificado", required: true }],
    label: (t) => t.nome,
  },
  materiais: {
    key: "materiais",
    title: "Materiais",
    scope: "global",
    singular: "material",
    fields: [
      { key: "nome", label: "Nome", placeholder: "Glock 18c", required: true },
      { key: "grupo_id", label: "Grupo (vazio = item único)", ref: "material-grupos" },
    ],
    label: (m) => m.nome,
    groupBy: { key: "grupo_id", reg: "material-grupos", noneLabel: "Itens únicos" },
  },
  "material-grupos": {
    key: "material-grupos",
    title: "Grupos de materiais",
    scope: "global",
    singular: "grupo de material",
    fields: [{ key: "nome", label: "Nome do grupo", placeholder: "Pistolas", required: true }],
    label: (g) => g.nome,
  },
  "hierarquia-policiais": {
    key: "hierarquia-policiais",
    title: "Patentes, classes e cargos",
    scope: "global",
    singular: "classificação",
    fields: [
      { key: "nome", label: "Nome", placeholder: "Ex.: Inspetor Regional", required: true },
      { key: "corporacao", label: "Corporação", options: CORPORACOES, default: "PM" },
      {
        key: "grupo", label: "Grupo", default: "Praças",
        options: [
          { value: "Oficiais", label: "Oficiais" },
          { value: "Praças especiais", label: "Praças especiais" },
          { value: "Praças", label: "Praças" },
          { value: "Classes", label: "Classes" },
          { value: "Cargos", label: "Cargos" },
          { value: "Classes e comando", label: "Classes e comando" },
          { value: "Outros", label: "Outros" },
        ],
      },
      { key: "ordem", label: "Ordem de exibição", placeholder: "1", default: "1" },
    ],
    label: (h) => `${h.corporacao} · ${h.grupo} · ${h.nome}`,
  },
};

export function useRegistry<T extends Item = Item>(key: RegKey) {
  const { activeCityId: cityId } = useActiveCity();
  const cityScoped = REGISTRIES[key].scope === "city";
  const effectiveCityId = cityScoped ? cityId : "";
  return useQuery({
    queryKey: effectiveCityId ? [key, effectiveCityId] : [key],
    queryFn: () => apiGet<T[]>(effectiveCityId ? `/${key}?cidade_id=${encodeURIComponent(effectiveCityId)}` : `/${key}`),
    enabled: !cityScoped || Boolean(effectiveCityId),
  });
}
