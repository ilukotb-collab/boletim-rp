import type { Artigo } from "@/lib/types";

export interface MaterialLinha {
  materialId: string;
  qtd: string;
}

export interface BoForm {
  guarnicaoId: string;
  viaturaId: string;
  tipoId: string;
  data: string | null; // null = usar data do servidor
  hora: string | null;
  encarregado: string; // ids de policiais
  r2: string;
  aux3: string;
  aux4: string;
  aux5: string;
  local: string;
  envolvidos: string[]; // ids de suspeitos
  veiculoId: string;
  situacaoId: string;
  materiais: MaterialLinha[];
  historico: string;
  incluirTotais: boolean;
}

export const emptyForm = (): BoForm => ({
  guarnicaoId: "",
  viaturaId: "",
  tipoId: "",
  data: null,
  hora: null,
  encarregado: "",
  r2: "",
  aux3: "",
  aux4: "",
  aux5: "",
  local: "",
  envolvidos: [""],
  veiculoId: "",
  situacaoId: "",
  materiais: [{ materialId: "", qtd: "" }],
  historico: "",
  incluirTotais: false,
});

/** Valores já resolvidos (nomes) para montar o texto. */
export interface BoResolvido {
  sigla: string;
  guarnicao: string;
  prefixo: string;
  moto: boolean;
  tipo: string;
  data: string;
  hora: string;
  equipe: { encarregado: string; r2: string; aux3: string; aux4: string; aux5: string };
  local: string;
  artigos: Artigo[];
  incluirTotais: boolean;
  historico: string;
  desfecho: string;
  materiais: string[];
  envolvidos: { nome: string; id: string }[];
  veiculo: { modelo: string; cor: string; placa: string; situacao: string };
}

export const formatArt = (art: string) => `Art. ${art.replace("§", " §")}`;

export const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function totais(artigos: Artigo[]) {
  return {
    pena: artigos.reduce((s, a) => s + a.pena, 0),
    multa: artigos.reduce((s, a) => s + a.multa, 0),
    fiancavel: artigos.every((a) => a.fianca),
  };
}

const SEP = "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━";

const bullets = (lines: string[]) => {
  const l = lines.map((x) => x.trim()).filter(Boolean);
  return l.length ? l.map((x) => `• ${x}`).join("\n") : "• ";
};

export type BoFormato = "discord" | "texto" | "fivem";

export function buildBo(r: BoResolvido, formato: BoFormato = "texto"): string {
  const dc = formato === "discord";
  // Discord usa marcadores Markdown; FiveM exporta texto limpo e recebe prévia visual própria.
  const boldLabels = dc;
  const b = (label: string, v: string) => (boldLabels ? `**${label}** ${v}` : `${label} ${v}`);
  const t = totais(r.artigos);
  const natureza = r.artigos.length
    ? r.artigos.map((a) => (dc ? `• **${formatArt(a.art)} —** ${a.crime}` : `• ${formatArt(a.art)} — ${a.crime}`)).join("\n") +
      (r.incluirTotais
        ? `\n• ${b("PENA TOTAL:", `${t.pena} meses`)} | ${b("MULTA TOTAL:", brl(t.multa))} | ${dc ? `**${t.fiancavel ? "FIANÇÁVEL" : "INAFIANÇÁVEL"}**` : t.fiancavel ? "FIANÇÁVEL" : "INAFIANÇÁVEL"}`
        : "")
    : "• ";
  const envolvidos = (r.envolvidos.length ? r.envolvidos : [{ nome: "", id: "" }])
    .map((e) => `${b("Nome:", e.nome)}\n${b("RG:", e.id)}`)
    .join("\n\n");
  const titulo = [r.sigla, r.guarnicao.toUpperCase(), r.prefixo.toUpperCase()].filter(Boolean).join(" ");
  const unidade = [r.guarnicao, r.prefixo ? `${r.prefixo}${r.moto ? " (Moto)" : ""}` : ""].filter(Boolean).join(" / ");
  const vei = [
    b("Modelo:", r.veiculo.modelo), b("Cor:", r.veiculo.cor),
    b("Placa:", r.veiculo.placa), b("Situação:", r.veiculo.situacao),
  ].join("\n");
  const equipe = [
    b("Encarregado(a):", r.equipe.encarregado), b("R2:", r.equipe.r2), b("3° Auxiliar:", r.equipe.aux3),
    b("4° Auxiliar:", r.equipe.aux4), b("5° Auxiliar:", r.equipe.aux5),
  ].join("\n");

  // FiveM recebe texto limpo: sem #, ** ou ##. A prévia web aplica o visual azul
  // separadamente, enquanto copiar/baixar entrega um texto pronto para colar.
  if (formato === "fivem") {
    const equipeFiveM = [
      b("Encarregada:", r.equipe.encarregado),
      b("R2:", r.equipe.r2),
      b("3° Auxiliar:", r.equipe.aux3),
      b("4° Auxiliar:", r.equipe.aux4),
      b("5° Auxiliar:", r.equipe.aux5),
    ].join("\n");
    const envolvidosFiveM = (r.envolvidos.length ? r.envolvidos : [{ nome: "", id: "" }])
      .map((e) => [
        b("Nome:", e.nome),
        b("RG:", e.id),
        b("Situação:", r.desfecho),
      ].join("\n"))
      .join("\n\n");

    return `BO - ${titulo}${r.tipo ? ` - ${r.tipo.toUpperCase()}` : ""}

${b("Data:", r.data)}
${b("Hora:", r.hora)}

${b("UNIDADE/PREFIXO:", unidade)}
${equipeFiveM}

${SEP}

LOCAL DOS FATOS:

${bullets(r.local.split("\n"))}

NATUREZA DA OCORRÊNCIA:

${natureza}

HISTÓRICO DA OCORRÊNCIA:

${r.historico}

MATERIAL APREENDIDO:

${bullets(r.materiais)}

${SEP}

ENVOLVIDO(S):

${envolvidosFiveM}

${SEP}

VEÍCULO:

${vei}`;
  }

  if (dc) {
    return `# ${titulo} - ${r.tipo.toUpperCase()}

${b("Data:", r.data)}
${b("Hora:", r.hora)}

## UNIDADE/PREFIXO: ${unidade}
${equipe}

### LOCAL DOS FATOS:
${bullets(r.local.split("\n"))}

### NATUREZA DA OCORRÊNCIA:
${natureza}

### HISTÓRICO DA OCORRÊNCIA:
${r.historico}

### MATERIAL APREENDIDO:
${bullets(r.materiais)}
${SEP}
### ENVOLVIDO(S):
${envolvidos}

${SEP}
### VEÍCULO:
${vei}`;
  }

  return `${titulo} - ${r.tipo.toUpperCase()}
${b("Data:", r.data)}
${b("Hora:", r.hora)}

UNIDADE/PREFIXO: ${unidade}
${equipe}

LOCAL DOS FATOS:
${bullets(r.local.split("\n"))}

NATUREZA DA OCORRÊNCIA:
${natureza}

HISTÓRICO DA OCORRÊNCIA:
${r.historico}

MATERIAL APREENDIDO:
${bullets(r.materiais)}

${SEP}

ENVOLVIDO(S):
${envolvidos}

${SEP}

VEÍCULO:
${vei}`;
}
