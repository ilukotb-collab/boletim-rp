import type { Artigo } from "@/lib/types";

export interface Envolvido {
  nome: string;
  id: string;
}

export interface BoForm {
  prefixo: string;
  tipo: string;
  data: string | null; // null = usar data do servidor
  hora: string | null;
  encarregado: string;
  r2: string;
  aux3: string;
  aux4: string;
  aux5: string;
  local: string;
  materiais: string;
  envolvidos: Envolvido[];
  veiculoModelo: string;
  veiculoCor: string;
  veiculoPlaca: string;
  veiculoSituacao: string;
  historico: string;
  incluirTotais: boolean;
}

export const emptyForm = (): BoForm => ({
  prefixo: "",
  tipo: "",
  data: null,
  hora: null,
  encarregado: "",
  r2: "",
  aux3: "",
  aux4: "",
  aux5: "",
  local: "",
  materiais: "",
  envolvidos: [{ nome: "", id: "" }],
  veiculoModelo: "",
  veiculoCor: "",
  veiculoPlaca: "",
  veiculoSituacao: "",
  historico: "",
  incluirTotais: true,
});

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

const bullets = (text: string) => {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines.map((l) => `• ${l}`).join("\n") : "• ";
};

export function buildBo(f: BoForm, data: string, hora: string, artigos: Artigo[]): string {
  const t = totais(artigos);
  const natureza = artigos.length
    ? artigos.map((a) => `• ${formatArt(a.art)} — ${a.crime}`).join("\n") +
      (f.incluirTotais
        ? `\n• PENA TOTAL: ${t.pena} meses | MULTA TOTAL: ${brl(t.multa)} | ${t.fiancavel ? "FIANÇÁVEL" : "INAFIANÇÁVEL"}`
        : "")
    : "• ";
  const envolvidos = f.envolvidos
    .filter((e, i) => i === 0 || e.nome || e.id)
    .map((e) => `Nome: ${e.nome}\nID: ${e.id}`)
    .join("\n\n");

  return `BOPM 3° BPCHQ HUMAITÁ ${f.prefixo.toUpperCase()} — ${f.tipo.toUpperCase()}
Data: ${data}
Hora: ${hora}

UNIDADE/PREFIXO: ${f.prefixo}
Encarregado(a): ${f.encarregado}
R2: ${f.r2}
3° Auxiliar: ${f.aux3}
4° Auxiliar: ${f.aux4}
5° Auxiliar: ${f.aux5}

LOCAL DOS FATOS:
${bullets(f.local)}

NATUREZA DA OCORRÊNCIA:
${natureza}

HISTÓRICO DA OCORRÊNCIA:
${f.historico}

MATERIAL APREENDIDO:
${bullets(f.materiais)}

${SEP}

ENVOLVIDO(S):
${envolvidos}

${SEP}

VEÍCULO:
Modelo: ${f.veiculoModelo}
Cor: ${f.veiculoCor}
Placa: ${f.veiculoPlaca}
Situação: ${f.veiculoSituacao}`;
}
