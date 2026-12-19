import { useEffect, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Copy, Download, Eraser, FileText, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/auth";
import type { Agora, Artigo, ArtigoJustificativa, CodigoPenalGrupo, Flags, HistoricoRequest, HistoricoResponse, PreencherRequest, PreencherResponse } from "@/lib/types";
import { buildBo, emptyForm, formatArt, type BoForm, type BoFormato } from "@/lib/bo";
import { REGISTRIES, SIGLA, useRegistry, type Item, type RegKey } from "@/lib/registries";
import { useActiveCity } from "@/lib/city";
import PenalPicker from "@/components/PenalPicker";
import { RegistrySelect } from "@/components/registry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function Section({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="bo-section rounded-xl border border-slate-800 bg-slate-900/60 backdrop-blur-sm p-5 space-y-4 animate-rise">
      <h2 className="bo-section-heading font-heading font-black uppercase tracking-tight text-lg flex items-center gap-3">
        <span className="bo-section-index font-mono text-xs text-amber-400 border border-amber-500/40 rounded px-1.5 py-0.5">{n}</span>
        <span className="bo-section-title">{title}</span>
      </h2>
      {children}
    </section>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label className="bo-field-label text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">{label}</Label>
      {children}
    </div>
  );
}

const FIVEM_SECTION_TITLES = new Set([
  "LOCAL DOS FATOS:",
  "NATUREZA DA OCORRÊNCIA:",
  "HISTÓRICO DA OCORRÊNCIA:",
  "MATERIAL APREENDIDO:",
  "ENVOLVIDO(S):",
  "VEÍCULO:",
]);

const FIVEM_FIELD_PATTERN = /^(Data:|Hora:|UNIDADE\/PREFIXO:|Encarregada:|R2:|3° Auxiliar:|4° Auxiliar:|5° Auxiliar:|Nome:|RG:|Situação:|Modelo:|Cor:|Placa:)(.*)$/;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Texto puro mantém a hierarquia visual em campos que não aceitam rich text.
// Os rótulos em maiúsculas destacam os campos sem depender de cor ou negrito.
function fiveMPlainText(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/^(Data|Hora|Encarregada|R2|3° Auxiliar|4° Auxiliar|5° Auxiliar|Nome|RG|Situação|Modelo|Cor|Placa):/gim, (label) => label.toLocaleUpperCase("pt-BR"));
}

// O clipboard recebe dois formatos: HTML com negrito e sem fundo, e texto puro
// como alternativa para campos do FiveM que não aceitam conteúdo formatado.
function buildFiveMClipboardHtml(text: string) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const content = lines.map((line) => {
    const safeLine = escapeHtml(line);
    if (!line.trim()) return '<div style="height:7px;line-height:7px;background:transparent;">&nbsp;</div>';
    if (/^[━─]{8,}$/.test(line.trim())) {
      return '<hr style="border:0;border-top:1px solid #8b9bb0;margin:22px 0 25px;background:transparent;" />';
    }
    if (line.startsWith("BO - ")) {
      return `<h2 style="margin:0 0 20px;font-family:Arial,sans-serif;font-size:23px;line-height:1.25;font-weight:700;color:#ffffff;background:transparent;">${safeLine}</h2>`;
    }
    if (FIVEM_SECTION_TITLES.has(line.trim())) {
      return `<h3 style="margin:23px 0 8px;font-family:Arial,sans-serif;font-size:14px;line-height:1.4;font-weight:700;color:#ffffff;background:transparent;">${safeLine}</h3>`;
    }
    const field = line.match(FIVEM_FIELD_PATTERN);
    if (field) {
      return `<p style="margin:0;min-height:21px;font-family:Arial,sans-serif;font-size:13px;line-height:1.55;color:#f4f7fc;background:transparent;"><strong style="font-weight:700;color:#ffffff;background:transparent;">${escapeHtml(field[1])}</strong>${escapeHtml(field[2])}</p>`;
    }
    const isBullet = line.startsWith("•");
    return `<p style="margin:0;padding-left:${isBullet ? "1px" : "0"};font-family:Arial,sans-serif;font-size:13px;line-height:1.55;color:#f4f7fc;white-space:pre-wrap;overflow-wrap:anywhere;background:transparent;">${safeLine}</p>`;
  }).join("");

  return `<html><body><div style="margin:0;padding:0;background:transparent;background-color:transparent;color:#f4f7fc;font-family:Arial,sans-serif;font-size:13px;line-height:1.55;">${content}</div></body></html>`;
}

function FiveMPreview({ text }: { text: string }) {
  // Ctrl+C envia HTML sem cor de fundo e uma alternativa de texto puro.
  const copiarSelecaoComoTextoFormatado = (event: ReactClipboardEvent<HTMLDivElement>) => {
    const selectedText = window.getSelection()?.toString();
    if (!selectedText) return;
    event.preventDefault();
    event.clipboardData.clearData();
    event.clipboardData.setData("text/plain", fiveMPlainText(selectedText));
    event.clipboardData.setData("text/html", buildFiveMClipboardHtml(selectedText));
  };

  return (
    <div
      data-testid="bo-preview"
      onCopy={copiarSelecaoComoTextoFormatado}
      className="bo-fivem-document max-h-[calc(100vh-9rem)] overflow-y-auto rounded-xl border shadow-2xl"
    >
      {text.split("\n").map((line, index) => {
        const key = `${index}-${line}`;
        if (!line.trim()) return <div key={key} className="bo-fivem-spacer" aria-hidden="true" />;
        if (/^[━─]{8,}$/.test(line.trim())) return <hr key={key} className="bo-fivem-divider" />;
        if (line.startsWith("BO - ")) return <h2 key={key} className="bo-fivem-title">{line}</h2>;
        if (FIVEM_SECTION_TITLES.has(line.trim())) return <h3 key={key} className="bo-fivem-section-title">{line}</h3>;

        const field = line.match(FIVEM_FIELD_PATTERN);
        if (field) {
          return (
            <p key={key} className="bo-fivem-field">
              <strong>{field[1]}</strong>{field[2]}
            </p>
          );
        }
        if (line.startsWith("•")) return <p key={key} className="bo-fivem-bullet">{line}</p>;
        return <p key={key} className="bo-fivem-paragraph">{line}</p>;
      })}
    </div>
  );
}

const DESFECHO_NAO_INFORMADO = "Não informado";

const DESFECHOS = [
  "Capturado e conduzido à delegacia",
  "Rendeu-se e foi conduzido à delegacia",
  "Ferido, encaminhado ao hospital e depois à delegacia",
  "Evadiu-se do local, não sendo localizado",
];

const FLAGS = [
  ["ordem_parada_desobedecida", "Desobedeceu ordem de parada"],
  ["fuga_veiculo", "Fuga em veículo"],
  ["direcao_perigosa", "Direção perigosa / calçada"],
  ["colisoes", "Colisões (postes, carros)"],
  ["capotou", "Capotou o veículo"],
  ["fuga_a_pe", "Fuga a pé"],
  ["resistencia", "Resistência à prisão"],
  ["disparos", "Houve disparos"],
] as const;

const TEXTO_PRE_ESCRITO =
  "Guarnição COE, viatura modelo Hilux 94003, encarregada Sub-Tenente Rita Nascimento e R2 Cabo Bela Vasconcelos. A equipe recebeu uma denúncia de furto qualificado na Avenida 23 de Maio, nas proximidades da Praça da Sé. Durante a averiguação, a equipe flagrou a ação e, ao avistarem os policiais, os suspeitos fugiram em um Uno preto, placa ABC1234. Durante o acompanhamento, o veículo capotou. Em seguida, os indivíduos tentaram fugir a pé, mas foram capturados e identificados como Luna Devil, RG 149, e Barbie Vasconcelos, RG 209. Ambos foram algemados. Com eles, foram encontrados dois lockpicks e uma pistola Glock 18C.";

const DEFAULT_FLAGS: Flags = {
  ordem_parada_desobedecida: false, fuga_veiculo: false, direcao_perigosa: false, colisoes: false,
  capotou: false, fuga_a_pe: false, resistencia: false, disparos: false,
};

const EQUIPE = [
  ["encarregado", "Encarregado(a)"],
  ["r2", "R2"],
  ["aux3", "3° Auxiliar"],
  ["aux4", "4° Auxiliar"],
  ["aux5", "5° Auxiliar"],
] as const;

const ALL_REGS = Object.keys(REGISTRIES) as RegKey[];

export default function BoBuilder() {
  const qc = useQueryClient();
  const [form, setForm] = useState<BoForm>(emptyForm);
  const [artSel, setArtSel] = useState<string[]>([]);
  const [flags, setFlags] = useState<Flags>(DEFAULT_FLAGS);
  const [tipoVeiculo, setTipoVeiculo] = useState("");
  const [desfecho, setDesfecho] = useState(DESFECHO_NAO_INFORMADO);
  const [articleReview, setArticleReview] = useState<{
    status: "idle" | "revisada" | "sem_artigos" | "indisponivel";
    details: ArtigoJustificativa[];
  }>({ status: "idle", details: [] });
  const [fatosLivres, setFatosLivres] = useState("");
  const [relato, setRelato] = useState("");
  const [formato, setFormato] = useState<BoFormato>("discord");
  const { activeCityId: storedPenalGroup, setActiveCity } = useActiveCity();

  const agora = useQuery({ queryKey: ["agora"], queryFn: () => apiGet<Agora>("/agora") });
  const penalGroups = useQuery({ queryKey: ["codigo-penal-grupos"], queryFn: () => apiGet<CodigoPenalGrupo[]>("/codigo-penal/grupos") });
  const activePenalGroupId = penalGroups.data?.some((g) => g.id === storedPenalGroup)
    ? storedPenalGroup
    : penalGroups.data?.find((g) => g.nome.toLocaleLowerCase("pt-BR") === "pirituba")?.id ?? penalGroups.data?.[0]?.id ?? "";
  useEffect(() => {
    if (activePenalGroupId && activePenalGroupId !== storedPenalGroup) setActiveCity(activePenalGroupId);
  }, [activePenalGroupId, storedPenalGroup, setActiveCity]);

  const previousCityId = useRef("");
  useEffect(() => {
    const previous = previousCityId.current;
    if (previous && activePenalGroupId && previous !== activePenalGroupId) {
      setArtSel([]);
      setArticleReview({ status: "idle", details: [] });
      setForm((current) => ({
        ...current,
        viaturaId: "",
        encarregado: "",
        r2: "",
        aux3: "",
        aux4: "",
        aux5: "",
        envolvidos: [""],
        veiculoId: "",
      }));
    }
    if (activePenalGroupId) previousCityId.current = activePenalGroupId;
  }, [activePenalGroupId]);
  const codigo = useQuery({
    queryKey: ["codigo-penal", activePenalGroupId],
    queryFn: () => apiGet<Artigo[]>(`/codigo-penal?grupo_id=${encodeURIComponent(activePenalGroupId)}`),
    enabled: Boolean(activePenalGroupId),
  });
  const guarnicoes = useRegistry("guarnicoes");
  const viaturas = useRegistry("viaturas");
  const policiais = useRegistry("policiais");
  const suspeitos = useRegistry("suspeitos");
  const veiculos = useRegistry("veiculos");
  const tipos = useRegistry("tipos-ocorrencia");
  const materiais = useRegistry("materiais");
  const situacoes = useRegistry("situacoes-veiculo");

  const set = <K extends keyof BoForm>(k: K, v: BoForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const find = (list: Item[] | undefined, id: string) => (list ?? []).find((x) => x.id === id);
  const norm = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, " ").trim().toLocaleUpperCase("pt-BR");
  const selectedGarrison = find(guarnicoes.data, form.guarnicaoId);
  const allGarrisons = guarnicoes.data ?? [];
  const specialGarrison = norm(selectedGarrison?.nome ?? "");
  const isDejemPm = selectedGarrison?.corporacao === "PM" && specialGarrison === "DEJEM PM";
  const isDecap = selectedGarrison?.corporacao === "PC" && specialGarrison === "DECAP";
  const isRondaCidada = selectedGarrison?.corporacao === "GCM" && specialGarrison === "RONDA CIDADA";
  const vehicleGarrisonId = isDejemPm
    ? allGarrisons.find((item) => item.corporacao === "PM" && norm(item.nome) === "49 BPM M")?.id ?? ""
    : selectedGarrison?.id ?? "";
  const eligiblePoliceGarrisons = selectedGarrison && (isDejemPm || isDecap || isRondaCidada)
    ? new Set(allGarrisons.filter((item) => item.corporacao === selectedGarrison.corporacao).map((item) => item.id))
    : null;
  const policeFilter = selectedGarrison
    ? (person: Item) => eligiblePoliceGarrisons
      ? eligiblePoliceGarrisons.has(person.guarnicao_id)
      : person.guarnicao_id === selectedGarrison.id
    : undefined;

  const artigos = codigo.data ?? [];
  const selecionados = artigos.filter((a) => artSel.includes(a.art));
  const data = form.data ?? agora.data?.data ?? "";
  const hora = form.hora ?? agora.data?.hora ?? "";

  const g = find(guarnicoes.data, form.guarnicaoId);
  const vtr = find(viaturas.data, form.viaturaId);
  const tipo = find(tipos.data, form.tipoId);
  const veic = find(veiculos.data, form.veiculoId);
  const situacao = find(situacoes.data, form.situacaoId);
  const envolvidos = form.envolvidos.map((id) => find(suspeitos.data, id)).filter((x): x is Item => Boolean(x));
  const pol = (id: string) => {
    const p = find(policiais.data, id);
    return p ? [p.patente, p.nome].filter(Boolean).join(" ") : "";
  };
  const matLinhas = form.materiais
    .map((m) => { const it = find(materiais.data, m.materialId); return it ? `${m.qtd ? `${m.qtd} ` : ""}${it.nome}` : ""; })
    .filter(Boolean);

  const boText = buildBo({
      sigla: g ? SIGLA[g.corporacao] ?? "BO" : "BO",
      guarnicao: g?.nome ?? "",
      prefixo: vtr?.prefixo ?? "",
      moto: vtr?.tipo === "moto",
      tipo: tipo?.nome ?? "",
      data, hora,
      equipe: { encarregado: pol(form.encarregado), r2: pol(form.r2), aux3: pol(form.aux3), aux4: pol(form.aux4), aux5: pol(form.aux5) },
      local: form.local,
      desfecho: desfecho === DESFECHO_NAO_INFORMADO ? "" : desfecho,
      artigos: selecionados,
      incluirTotais: form.incluirTotais,
      historico: form.historico,
      materiais: matLinhas,
      envolvidos: envolvidos.map((s) => ({ nome: s.nome, id: s.rg })),
      veiculo: { modelo: veic?.modelo ?? "", cor: veic?.cor ?? "", placa: veic?.placa ?? "", situacao: situacao?.nome ?? "" },
  }, formato);

  const gerar = useMutation({
    mutationFn: () => {
      const body: HistoricoRequest = {
        ...flags,
        grupo_id: activePenalGroupId,
        guarnicao: g?.nome ?? "",
        tipo_ocorrencia: tipo?.nome ?? "",
        local_denuncia: form.local,
        tipo_veiculo: tipoVeiculo || (veic ? [veic.modelo, veic.cor].filter(Boolean).join(" ") : ""),
        envolvidos: envolvidos.map((e) => `${e.nome} RG: ${e.rg}`).join("; "),
        desfecho: desfecho === DESFECHO_NAO_INFORMADO ? "" : desfecho,
        materiais: matLinhas.join("; "),
        artigos: selecionados.map((a) => `${formatArt(a.art)} ${a.crime}`),
        fatos_livres: fatosLivres,
      };
      return apiPost<HistoricoResponse>("/historico/gerar", body);
    },
    onSuccess: (r) => { set("historico", r.historico); toast.success("Histórico gerado pela IA!"); },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível gerar o histórico. Tente novamente.")),
  });

  const preencher = useMutation({
    mutationFn: () => apiPost<PreencherResponse>("/bo/preencher", { relato, grupo_id: activePenalGroupId } satisfies PreencherRequest),
    onMutate: () => setArticleReview({ status: "idle", details: [] }),
    onSuccess: (r) => {
      ALL_REGS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      setForm((f) => ({
        ...f,
        guarnicaoId: r.guarnicao_id || f.guarnicaoId,
        viaturaId: r.viatura_id || f.viaturaId,
        tipoId: r.tipo_id || f.tipoId,
        local: r.local || f.local,
        encarregado: r.encarregado || f.encarregado,
        r2: r.r2 || f.r2,
        aux3: r.aux3 || f.aux3,
        aux4: r.aux4 || f.aux4,
        aux5: r.aux5 || f.aux5,
        envolvidos: r.suspeito_ids.length ? r.suspeito_ids : f.envolvidos,
        veiculoId: r.veiculo_id || f.veiculoId,
        situacaoId: r.veiculo_situacao_id || f.situacaoId,
        materiais: r.materiais.length ? r.materiais.map((m) => ({ materialId: m.material_id, qtd: m.qtd })) : f.materiais,
        historico: r.historico || f.historico,
      }));
      // A nova análise substitui a seleção anterior, inclusive quando nenhum artigo foi confirmado.
      setArtSel(r.artigos);
      setArticleReview({ status: r.revisao_penal, details: r.artigos_justificativas ?? [] });
      setFlags(r.flags);
      setTipoVeiculo(r.tipo_veiculo || "");
      setDesfecho(r.desfecho || DESFECHO_NAO_INFORMADO);
      setFatosLivres(relato);
      toast.success("B.O preenchido pela IA. Revise os campos antes de finalizar.");
      if (r.revisao_penal === "indisponivel") {
        toast.warning("A segunda revisão dos artigos não ficou disponível. Nenhum artigo foi selecionado automaticamente.");
      } else if (r.revisao_penal === "revisada" && !r.artigos.length) {
        toast.info("A revisão não confirmou artigos penais para este relato.");
      }
      if (r.criados.length) toast.info(`Cadastrados automaticamente: ${r.criados.join(", ")}`);
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível preencher o B.O. Tente novamente.")),
  });

  const toggleArt = (art: string) =>
    setArtSel((s) => (s.includes(art) ? s.filter((x) => x !== art) : [...s, art]));

  const registrarLogBo = async (origem: "copiado" | "baixado") => {
    try {
      await apiPost("/bo/registrar", {
        texto: boText,
        origem,
        cidade_id: activePenalGroupId,
        tipo_ocorrencia: tipo?.nome ?? "",
        guarnicao: g?.nome ?? "",
        viatura: vtr?.prefixo ?? "",
      });
    } catch (e) {
      toast.error(`O B.O foi ${origem}, mas não foi possível registrar o autor no log: ${errorMessage(e)}`);
    }
  };

  const copiar = async () => {
    try {
      const isFiveM = formato === "fivem";
      const textoParaCopiar = isFiveM ? fiveMPlainText(boText) : boText;
      let copied = false;

      // Quando suportado, grava HTML rico sem fundo + texto puro de compatibilidade.
      // Editores ricos recebem negrito; campos de jogo comuns recebem texto limpo.
      if (isFiveM && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          const clipboardItem = new ClipboardItem({
            "text/plain": new Blob([textoParaCopiar], { type: "text/plain" }),
            "text/html": new Blob([buildFiveMClipboardHtml(boText)], { type: "text/html" }),
          });
          await navigator.clipboard.write([clipboardItem]);
          copied = true;
        } catch {
          // Alguns navegadores ou destinos não aceitam o formato HTML no clipboard.
        }
      }

      if (!copied && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(textoParaCopiar);
          copied = true;
        } catch {
          // Continua para o fallback legado abaixo.
        }
      }

      if (!copied) {
        const temporary = document.createElement("textarea");
        temporary.value = textoParaCopiar;
        temporary.setAttribute("readonly", "");
        temporary.style.position = "fixed";
        temporary.style.left = "-9999px";
        document.body.appendChild(temporary);
        temporary.select();
        copied = document.execCommand("copy");
        temporary.remove();
      }

      if (!copied) throw new Error("O navegador recusou a cópia");
      toast.success("B.O copiado para a área de transferência!");
      await registrarLogBo("copiado");
    } catch {
      toast.error("Não foi possível copiar o B.O. Verifique a permissão da área de transferência.");
    }
  };

  const baixar = () => {
    // Mantém o object URL ativo durante o início da transferência; revogar logo após click
    // pode interromper o download em alguns navegadores.
    const blob = new Blob(["\uFEFF", boText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safePrefix = (vtr?.prefixo || "viatura").replace(/[^a-z0-9_-]/gi, "_");
    const safeDate = (data || "sem-data").replace(/[^a-z0-9_-]/gi, "_");
    a.href = url;
    a.download = `BO_${safePrefix}_${safeDate}.txt`;
    a.style.position = "fixed";
    a.style.left = "-9999px";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast.success("Download do B.O iniciado.");
    void registrarLogBo("baixado");
  };

  const limpar = () => {
    setForm(emptyForm());
    setArtSel([]);
    setFatosLivres("");
    setTipoVeiculo("");
    setRelato("");
    setFlags(DEFAULT_FLAGS);
    setDesfecho(DESFECHO_NAO_INFORMADO);
    setArticleReview({ status: "idle", details: [] });
    qc.invalidateQueries({ queryKey: ["agora"] });
    toast("Formulário limpo");
  };

  const envIds = form.envolvidos.filter(Boolean);

  return (
    <div className="bo-builder-grid grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="bo-form-column lg:col-span-7 space-y-6">
        <section className="page-hero page-hero-with-image animate-rise">
          <div className="page-hero-main">
            <div className="page-hero-eyebrow"><span className="page-hero-dot" /> PM · PC · GCM <span className="page-hero-eyebrow-divider">/</span> REGISTRO OPERACIONAL</div>
            <h1 className="page-hero-title">Novo boletim <span>de ocorrência</span></h1>
            <p className="page-hero-description">Organize os dados da ocorrência, confira o enquadramento e acompanhe a montagem do documento em tempo real.</p>
          </div>
          <div className="page-hero-meta" aria-label="Recursos do sistema">
            <div className="page-hero-meta-item"><span className="page-hero-meta-icon"><Wand2 className="size-4" /></span><span><strong>Assistente IA</strong><small>Preenchimento orientado</small></span></div>
            <div className="page-hero-meta-item"><span className="page-hero-meta-icon page-hero-meta-icon-gold"><CheckCircle2 className="size-4" /></span><span><strong>Conferência penal</strong><small>Revisão antes da seleção</small></span></div>
            <div className="page-hero-meta-item"><span className="page-hero-meta-icon page-hero-meta-icon-green"><FileText className="size-4" /></span><span><strong>Prévia instantânea</strong><small>Documento editável</small></span></div>
          </div>
        </section>

        <section className="ai-panel rounded-xl border border-blue-500/40 bg-gradient-to-br from-blue-950/60 to-slate-900/60 p-5 space-y-3 animate-rise">
          <div className="ai-panel-heading">
            <div className="ai-panel-icon"><Wand2 className="size-5 text-amber-300" /></div>
            <div className="min-w-0"><h2 className="font-heading font-black uppercase tracking-tight text-lg">Preenchimento automático com IA</h2><p>Descreva os fatos com suas próprias palavras.</p></div>
            <span className="ai-panel-tag">ASSISTENTE</span>
          </div>
          <Textarea
            data-testid="ia-relato-input"
            rows={4}
            className="ai-prompt-input"
            placeholder="Ex: Guarnição ROMU, viatura GCM-102, encarregado Sgt Rocha e R2 Sd Lima. Denúncia de furto qualificado na Praça Legion. Suspeito João Silva RG 5521 fugiu num Sultan preto placa ABC1234, capotou e fugiu a pé. Apreendemos 2 lockpicks e 1 pistola."
            value={relato}
            onChange={(e) => setRelato(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setRelato(TEXTO_PRE_ESCRITO)}>
              Texto Pré-Escrito
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRelato("") } disabled={!relato}>
              Limpar Preenchimento
            </Button>
          </div>
          <Button
            data-testid="ia-preencher-button"
            onClick={() => preencher.mutate()}
            disabled={preencher.isPending || relato.trim().length < 3}
            className={preencher.isPending ? "animate-beacon" : ""}
          >
            <Sparkles className="size-4" />
            {preencher.isPending ? "Analisando relato e revisando artigos…" : "Preencher B.O com IA"}
          </Button>
          <p className="ai-panel-note">A IA analisa os fatos e compara os possíveis enquadramentos com o código penal da cidade ativa. Uma segunda revisão é feita antes da seleção automática. Confira os campos e o texto final antes de utilizar o boletim.</p>
          {articleReview.status !== "idle" && (
            <div
              className={`rounded-lg border p-3 space-y-2 ${articleReview.status === "indisponivel" ? "border-amber-500/40 bg-amber-950/20" : "border-emerald-500/30 bg-emerald-950/15"}`}
              role="status"
              data-testid="ia-penal-review"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                {articleReview.status === "indisponivel" ? (
                  <><AlertTriangle className="size-4 text-amber-400" /> Revisão adicional indisponível</>
                ) : articleReview.status === "sem_artigos" ? (
                  <><CheckCircle2 className="size-4 text-emerald-400" /> Nenhum artigo sugerido</>
                ) : (
                  <><CheckCircle2 className="size-4 text-emerald-400" /> Conferência dos artigos concluída</>
                )}
              </div>
              {articleReview.status === "indisponivel" ? (
                <p className="text-xs text-slate-300">Nenhum artigo foi marcado automaticamente porque a segunda conferência não foi concluída. Confira o relato e selecione manualmente os artigos adequados.</p>
              ) : articleReview.details.length ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-400">Artigos mantidos após a revisão. Confira se correspondem aos fatos e às regras do servidor:</p>
                  {articleReview.details.map((item) => (
                    <div key={item.art} className="rounded-md bg-slate-950/50 px-3 py-2">
                      <p className="text-xs font-semibold text-amber-300">Art. {item.art} — {item.crime}</p>
                      <p className="mt-1 text-xs text-slate-300">{item.justificativa}</p>
                    </div>
                  ))}
                </div>
              ) : articleReview.status === "sem_artigos" ? (
                <p className="text-xs text-slate-300">A primeira análise não identificou um artigo que pudesse ser sugerido com os fatos informados. Nenhum artigo anterior foi mantido; confira e faça a seleção manual quando necessário.</p>
              ) : (
                <p className="text-xs text-slate-300">A segunda revisão não confirmou nenhum dos artigos inicialmente sugeridos. Nenhum artigo foi marcado automaticamente; confira o relato e selecione manualmente se necessário.</p>
              )}
            </div>
          )}
        </section>

        <Section n="01" title="Guarnição & Equipe">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Guarnição">
              <RegistrySelect
                reg="guarnicoes" testid="bo-guarnicao-select" value={form.guarnicaoId}
                onChange={(id) => {
                  const nextGarrison = find(guarnicoes.data, id);
                  const nextVehicleGarrisonId = nextGarrison?.corporacao === "PM" && norm(nextGarrison.nome) === "DEJEM PM"
                    ? allGarrisons.find((item) => item.corporacao === "PM" && norm(item.nome) === "49 BPM M")?.id ?? ""
                    : id;
                  setForm((f) => ({
                    ...f,
                    guarnicaoId: id,
                    viaturaId: find(viaturas.data, f.viaturaId)?.guarnicao_id === nextVehicleGarrisonId ? f.viaturaId : "",
                    encarregado: "", r2: "", aux3: "", aux4: "", aux5: "",
                  }));
                }}
              />
            </Field>
            <Field label="Prefixo da viatura">
              <RegistrySelect
                reg="viaturas" testid="bo-viatura-select" value={form.viaturaId}
                onChange={(id) => set("viaturaId", id)}
                filter={form.guarnicaoId ? (v) => v.guarnicao_id === vehicleGarrisonId : undefined}
                defaults={vehicleGarrisonId ? { guarnicao_id: vehicleGarrisonId } : undefined}
              />
            </Field>
            <Field label="Tipo de ocorrência" className="sm:col-span-2">
              <RegistrySelect reg="tipos-ocorrencia" testid="bo-tipo-select" value={form.tipoId} onChange={(id) => set("tipoId", id)} />
            </Field>
            <Field label="Data">
              <Input data-testid="bo-data-input" value={data} onChange={(e) => set("data", e.target.value)} />
            </Field>
            <Field label="Hora">
              <Input data-testid="bo-hora-input" value={hora} onChange={(e) => set("hora", e.target.value)} />
            </Field>
            {EQUIPE.map(([k, label]) => (
              <Field key={k} label={label}>
                <RegistrySelect
                  reg="policiais" testid={`bo-${k}-select`} value={form[k]} onChange={(id) => set(k, id)}
                  allowNone filter={policeFilter}
                />
              </Field>
            ))}
          </div>
        </Section>

        <Section n="02" title="Local dos fatos">
          <Field label="Local (uma linha por item)">
            <Textarea data-testid="bo-local-input" rows={2} placeholder="Ex: Praça Legion Square, próximo ao estacionamento" value={form.local} onChange={(e) => set("local", e.target.value)} />
          </Field>
        </Section>

        <Section n="03" title="Natureza da ocorrência">
          <PenalPicker artigos={artigos} selected={artSel} onToggle={toggleArt} loading={codigo.isLoading} />
          <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
            <Checkbox data-testid="bo-incluir-totais-checkbox" checked={form.incluirTotais} onCheckedChange={(v) => set("incluirTotais", Boolean(v))} />
            Incluir pena/multa/fiança totais no B.O
          </label>
        </Section>

        <Section n="04" title="Envolvido(s) & Veículo">
          <div className="space-y-3">
            {form.envolvidos.map((id, i) => (
              <div key={i} className="flex gap-2 items-end">
                <Field label={`Envolvido ${i + 1}`} className="flex-1 min-w-0">
                  <RegistrySelect
                    reg="suspeitos" testid={`bo-envolvido-select-${i}`} value={id}
                    onChange={(v) => set("envolvidos", form.envolvidos.map((x, j) => (j === i ? v : x)))}
                  />
                </Field>
                <Button
                  variant="ghost" size="icon" aria-label="Remover envolvido"
                  data-testid={`bo-envolvido-remove-${i}`}
                  disabled={form.envolvidos.length === 1}
                  onClick={() => set("envolvidos", form.envolvidos.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <Button variant="secondary" size="sm" data-testid="bo-add-envolvido-button" onClick={() => set("envolvidos", [...form.envolvidos, ""])}>
              <Plus className="size-4" /> Adicionar envolvido
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-800">
            <Field label={envIds.length ? "Veículo (dos envolvidos)" : "Veículo"} className="sm:col-span-3">
              <RegistrySelect
                reg="veiculos" testid="bo-veiculo-select" value={form.veiculoId} allowNone
                onChange={(id) => set("veiculoId", id)}
                filter={envIds.length ? (v) => envIds.includes(v.suspeito_id) : undefined}
                defaults={envIds[0] ? { suspeito_id: envIds[0] } : undefined}
              />
            </Field>
            <Field label="Situação" className="sm:col-span-3">
              <RegistrySelect reg="situacoes-veiculo" testid="bo-veiculo-situacao-select" value={form.situacaoId} allowNone onChange={(id) => set("situacaoId", id)} />
            </Field>
          </div>
        </Section>

        <Section n="05" title="Material apreendido">
          <div className="space-y-3">
            {form.materiais.map((m, i) => (
              <div key={i} className="flex gap-2 items-end">
                <Field label="Qtd" className="w-20 shrink-0">
                  <Input
                    data-testid={`bo-material-qtd-${i}`} placeholder="01" value={m.qtd}
                    onChange={(e) => set("materiais", form.materiais.map((x, j) => (j === i ? { ...x, qtd: e.target.value } : x)))}
                  />
                </Field>
                <Field label={`Material ${i + 1}`} className="flex-1 min-w-0">
                  <RegistrySelect
                    reg="materiais" testid={`bo-material-select-${i}`} value={m.materialId}
                    onChange={(v) => set("materiais", form.materiais.map((x, j) => (j === i ? { ...x, materialId: v } : x)))}
                  />
                </Field>
                <Button
                  variant="ghost" size="icon" aria-label="Remover material" data-testid={`bo-material-remove-${i}`}
                  disabled={form.materiais.length === 1}
                  onClick={() => set("materiais", form.materiais.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <Button variant="secondary" size="sm" data-testid="bo-add-material-button" onClick={() => set("materiais", [...form.materiais, { materialId: "", qtd: "" }])}>
              <Plus className="size-4" /> Adicionar material
            </Button>
          </div>
        </Section>

        <Section n="06" title="Histórico (IA)">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Veículo do suspeito (para a IA)">
              <Input data-testid="ia-tipo-veiculo-input" placeholder="Ex: motocicleta, sedan preto, a pé" value={tipoVeiculo} onChange={(e) => setTipoVeiculo(e.target.value)} />
            </Field>
            <Field label="Desfecho">
              <Select value={desfecho} onValueChange={(v: string) => setDesfecho(v)}>
                <SelectTrigger className="w-full" data-testid="ia-desfecho-select"><SelectValue>{(v) => v as string}</SelectValue></SelectTrigger>
                <SelectContent>
                  {[...new Set([DESFECHO_NAO_INFORMADO, ...DESFECHOS, desfecho])].map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {FLAGS.map(([k, label]) => (
              <label key={k} className="bo-flag-card flex items-center gap-2 rounded-md border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm cursor-pointer hover:border-blue-500/40 transition-colors duration-150">
                <Checkbox data-testid={`ia-flag-${k}`} checked={flags[k]} onCheckedChange={(v) => setFlags((f) => ({ ...f, [k]: Boolean(v) }))} />
                {label}
              </label>
            ))}
          </div>
          <Field label="O que aconteceu (relato livre)">
            <Textarea data-testid="ia-fatos-livres-input" rows={3} placeholder="Ex: o suspeito jogou uma sacola pela janela durante a fuga…" value={fatosLivres} onChange={(e) => setFatosLivres(e.target.value)} />
          </Field>
          <Button
            data-testid="ia-gerar-historico-button"
            onClick={() => gerar.mutate()}
            disabled={gerar.isPending}
            className={gerar.isPending ? "animate-beacon w-full sm:w-auto" : "w-full sm:w-auto"}
          >
            <Sparkles className="size-4" />
            {gerar.isPending ? "Redigindo histórico…" : "Gerar histórico com IA"}
          </Button>
          <Field label="Histórico da ocorrência (editável)">
            <Textarea data-testid="bo-historico-input" rows={9} className="font-mono text-sm" placeholder="Clique em “Gerar histórico com IA” ou escreva aqui." value={form.historico} onChange={(e) => set("historico", e.target.value)} />
          </Field>
        </Section>
      </div>

      <aside className="bo-preview-panel lg:col-span-5 lg:sticky lg:top-20 space-y-3">
        <div className="bo-preview-header">
          <div className="bo-preview-heading">
            <span className="bo-preview-live-dot" />
            <div><p>Prévia do documento</p><small>Atualizada automaticamente</small></div>
          </div>
          <div className="bo-preview-actions">
            <Button size="sm" variant="ghost" onClick={limpar} data-testid="bo-limpar-button"><Eraser className="size-4" /> Limpar Tudo</Button>
            <Button size="sm" variant="outline" onClick={baixar} data-testid="bo-baixar-button"><Download className="size-4" /> .txt</Button>
            <Button size="sm" onClick={copiar} data-testid="bo-copiar-button" className="bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-95 transition-transform"><Copy className="size-4" /> Copiar B.O</Button>
          </div>
        </div>
        <div className="bo-preview-format inline-flex rounded-md border border-slate-800 bg-slate-950/60 p-0.5" role="tablist" aria-label="Formato do documento">
          {(["discord", "texto", "fivem"] as const).map((f) => (
            <button
              key={f}
              type="button"
              data-testid={`bo-formato-${f}`}
              onClick={() => setFormato(f)}
              className={`bo-preview-format-option px-3 py-1 text-xs font-semibold uppercase tracking-wider rounded transition-colors duration-150 ${formato === f ? "bg-blue-600 text-white" : "text-slate-400 hover:text-slate-100"}`}
            >
              {f === "discord" ? "Discord" : f === "texto" ? "Texto simples" : "Texto para FiveM"}
            </button>
          ))}
        </div>
        {formato === "fivem" ? (
          <FiveMPreview text={boText} />
        ) : (
          <pre
            data-testid="bo-preview"
            className="bo-preview-terminal bg-terminal border border-slate-800 rounded-xl p-5 font-mono text-[13px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words max-h-[calc(100vh-9rem)] overflow-y-auto shadow-2xl shadow-blue-950/40"
          >
            {boText}
          </pre>
        )}
      </aside>
    </div>
  );
}
