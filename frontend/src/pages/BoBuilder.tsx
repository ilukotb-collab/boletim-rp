import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Download, Eraser, Plus, Sparkles, Trash2, UserPlus } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import type { Agora, Artigo, HistoricoRequest, HistoricoResponse, Policial, Suspeito, Viatura } from "@/lib/types";
import { buildBo, emptyForm, formatArt, type BoForm } from "@/lib/bo";
import PenalPicker from "@/components/PenalPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function Section({ n, title, children, action }: { n: string; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 backdrop-blur-sm p-5 space-y-4 animate-rise">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-heading font-black uppercase tracking-tight text-lg flex items-center gap-3">
          <span className="font-mono text-xs text-amber-400 border border-amber-500/40 rounded px-1.5 py-0.5">{n}</span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">{label}</Label>
      {children}
    </div>
  );
}

const TIPOS = [
  "Tráfico de drogas", "Porte ilegal de arma", "Roubo a loja de departamento", "Roubo de banco",
  "Roubo de veículo", "Fuga da autoridade policial", "Disparo de arma de fogo", "Sequestro", "Homicídio",
];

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

type FlagKey = (typeof FLAGS)[number][0];

const policialLabel = (p: Policial) =>
  `${p.patente ? `${p.patente} ` : ""}${p.nome}${p.id_rp ? ` | ID ${p.id_rp}` : ""}`;

export default function BoBuilder() {
  const qc = useQueryClient();
  const [form, setForm] = useState<BoForm>(emptyForm);
  const [artSel, setArtSel] = useState<string[]>([]);
  const [flags, setFlags] = useState<Record<FlagKey, boolean>>({
    ordem_parada_desobedecida: true, fuga_veiculo: true, direcao_perigosa: false, colisoes: false,
    capotou: false, fuga_a_pe: false, resistencia: false, disparos: false,
  });
  const [tipoVeiculo, setTipoVeiculo] = useState("");
  const [desfecho, setDesfecho] = useState(DESFECHOS[0]);
  const [fatosLivres, setFatosLivres] = useState("");

  const agora = useQuery({ queryKey: ["agora"], queryFn: () => apiGet<Agora>("/agora") });
  const codigo = useQuery({ queryKey: ["codigo-penal"], queryFn: () => apiGet<Artigo[]>("/codigo-penal"), staleTime: Infinity });
  const viaturas = useQuery({ queryKey: ["viaturas"], queryFn: () => apiGet<Viatura[]>("/viaturas") });
  const policiais = useQuery({ queryKey: ["policiais"], queryFn: () => apiGet<Policial[]>("/policiais") });
  const suspeitos = useQuery({ queryKey: ["suspeitos"], queryFn: () => apiGet<Suspeito[]>("/suspeitos") });

  const set = <K extends keyof BoForm>(k: K, v: BoForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const artigos = codigo.data ?? [];
  const selecionados = artigos.filter((a) => artSel.includes(a.art));
  const data = form.data ?? agora.data?.data ?? "";
  const hora = form.hora ?? agora.data?.hora ?? "";
  const boText = useMemo(() => buildBo(form, data, hora, selecionados), [form, data, hora, selecionados]);

  const gerar = useMutation({
    mutationFn: () => {
      const body: HistoricoRequest = {
        ...flags,
        tipo_ocorrencia: form.tipo,
        local_denuncia: form.local,
        tipo_veiculo: tipoVeiculo || [form.veiculoModelo, form.veiculoCor].filter(Boolean).join(" "),
        envolvidos: form.envolvidos.filter((e) => e.nome || e.id).map((e) => `${e.nome} RG: ${e.id}`).join("; "),
        desfecho,
        materiais: form.materiais.split("\n").filter(Boolean).join("; "),
        artigos: selecionados.map((a) => `${formatArt(a.art)} ${a.crime}`),
        fatos_livres: fatosLivres,
      };
      return apiPost<HistoricoResponse>("/historico/gerar", body);
    },
    onSuccess: (r) => {
      set("historico", r.historico);
      toast.success("Histórico gerado pela IA!");
    },
    onError: () => toast.error("Não foi possível gerar o histórico. Tente novamente."),
  });

  const toggleArt = (art: string) =>
    setArtSel((s) => (s.includes(art) ? s.filter((x) => x !== art) : [...s, art]));

  const updEnv = (i: number, k: "nome" | "id", v: string) =>
    set("envolvidos", form.envolvidos.map((e, j) => (j === i ? { ...e, [k]: v } : e)));

  const addSuspeito = (s: Suspeito) => {
    setForm((f) => {
      const env = f.envolvidos.filter((e) => e.nome || e.id);
      return {
        ...f,
        envolvidos: [...env, { nome: s.nome, id: s.rg }],
        veiculoModelo: f.veiculoModelo || s.veiculo_modelo,
        veiculoCor: f.veiculoCor || s.veiculo_cor,
        veiculoPlaca: f.veiculoPlaca || s.veiculo_placa,
      };
    });
    toast.success(`${s.nome} adicionado aos envolvidos`);
  };

  const copiar = async () => {
    await navigator.clipboard.writeText(boText);
    toast.success("B.O copiado para a área de transferência!");
  };

  const baixar = () => {
    const blob = new Blob([boText], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `BOPM_${form.prefixo || "viatura"}_${data.replaceAll("/", "-")}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const limpar = () => {
    setForm(emptyForm());
    setArtSel([]);
    setFatosLivres("");
    setTipoVeiculo("");
    qc.invalidateQueries({ queryKey: ["agora"] });
    toast("Formulário limpo");
  };

  const officerInput = (k: "encarregado" | "r2" | "aux3" | "aux4" | "aux5", label: string) => (
    <Field label={label}>
      <Input
        list="policiais-datalist"
        data-testid={`bo-${k}-input`}
        placeholder="Selecione ou digite"
        value={form[k]}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <datalist id="policiais-datalist">
        {(policiais.data ?? []).map((p) => <option key={p.id} value={policialLabel(p)} />)}
      </datalist>
      <datalist id="viaturas-datalist">
        {(viaturas.data ?? []).map((v) => <option key={v.id} value={v.prefixo}>{v.modelo}</option>)}
      </datalist>
      <datalist id="tipos-datalist">
        {TIPOS.map((t) => <option key={t} value={t} />)}
      </datalist>

      <div className="lg:col-span-7 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Polícia Militar · 3° BPChq Humaitá</p>
          <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1">Boletim de Ocorrência</h1>
          <p className="text-slate-400 mt-2 max-w-xl">Preencha os campos, marque os artigos e deixe a IA redigir o histórico. O B.O é montado ao vivo ao lado.</p>
        </div>

        <Section n="01" title="Cabeçalho & Equipe">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Prefixo da viatura">
              <Input list="viaturas-datalist" data-testid="bo-prefixo-input" placeholder="Ex: CHQ-3021" value={form.prefixo} onChange={(e) => set("prefixo", e.target.value)} />
            </Field>
            <Field label="Tipo de ocorrência">
              <Input list="tipos-datalist" data-testid="bo-tipo-input" placeholder="Ex: Tráfico de drogas" value={form.tipo} onChange={(e) => set("tipo", e.target.value)} />
            </Field>
            <Field label="Data">
              <Input data-testid="bo-data-input" value={data} onChange={(e) => set("data", e.target.value)} />
            </Field>
            <Field label="Hora">
              <Input data-testid="bo-hora-input" value={hora} onChange={(e) => set("hora", e.target.value)} />
            </Field>
            {officerInput("encarregado", "Encarregado(a)")}
            {officerInput("r2", "R2")}
            {officerInput("aux3", "3° Auxiliar")}
            {officerInput("aux4", "4° Auxiliar")}
            {officerInput("aux5", "5° Auxiliar")}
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

        <Section
          n="04"
          title="Envolvido(s) & Veículo"
          action={
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" data-testid="bo-add-suspeito-cadastro-button" />}>
                <UserPlus className="size-4" /> Do cadastro
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {(suspeitos.data ?? []).length === 0 && <DropdownMenuItem disabled>Nenhum suspeito cadastrado</DropdownMenuItem>}
                {(suspeitos.data ?? []).map((s) => (
                  <DropdownMenuItem key={s.id} onClick={() => addSuspeito(s)} data-testid={`bo-suspeito-option-${s.id}`}>
                    {s.nome} {s.rg && <span className="text-slate-500 ml-1">RG {s.rg}</span>}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        >
          <div className="space-y-3">
            {form.envolvidos.map((e, i) => (
              <div key={i} className="grid grid-cols-[1fr_8rem_auto] gap-2 items-end">
                <Field label={`Nome ${i + 1}`}>
                  <Input data-testid={`bo-envolvido-nome-${i}`} value={e.nome} onChange={(ev) => updEnv(i, "nome", ev.target.value)} />
                </Field>
                <Field label="ID / RG">
                  <Input data-testid={`bo-envolvido-id-${i}`} value={e.id} onChange={(ev) => updEnv(i, "id", ev.target.value)} />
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
            <Button variant="secondary" size="sm" data-testid="bo-add-envolvido-button" onClick={() => set("envolvidos", [...form.envolvidos, { nome: "", id: "" }])}>
              <Plus className="size-4" /> Adicionar envolvido
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
            <Field label="Modelo" className="pt-3"><Input data-testid="bo-veiculo-modelo-input" value={form.veiculoModelo} onChange={(e) => set("veiculoModelo", e.target.value)} /></Field>
            <Field label="Cor" className="pt-3"><Input data-testid="bo-veiculo-cor-input" value={form.veiculoCor} onChange={(e) => set("veiculoCor", e.target.value)} /></Field>
            <Field label="Placa" className="pt-3"><Input data-testid="bo-veiculo-placa-input" value={form.veiculoPlaca} onChange={(e) => set("veiculoPlaca", e.target.value)} /></Field>
            <Field label="Situação" className="pt-3"><Input data-testid="bo-veiculo-situacao-input" placeholder="Apreendido" value={form.veiculoSituacao} onChange={(e) => set("veiculoSituacao", e.target.value)} /></Field>
          </div>
        </Section>

        <Section n="05" title="Material apreendido">
          <Textarea data-testid="bo-materiais-input" rows={3} placeholder={"Uma linha por item. Ex:\n01 Pistola\n50 munições"} value={form.materiais} onChange={(e) => set("materiais", e.target.value)} />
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
                  {DESFECHOS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {FLAGS.map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 rounded-md border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm cursor-pointer hover:border-blue-500/40 transition-colors duration-150">
                <Checkbox data-testid={`ia-flag-${k}`} checked={flags[k]} onCheckedChange={(v) => setFlags((f) => ({ ...f, [k]: Boolean(v) }))} />
                {label}
              </label>
            ))}
          </div>
          <Field label="O que aconteceu (relato livre)">
            <Textarea data-testid="ia-fatos-livres-input" rows={3} placeholder="Ex: o suspeito jogou uma sacola pela janela durante a fuga, contendo 20 trouxinhas…" value={fatosLivres} onChange={(e) => setFatosLivres(e.target.value)} />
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

      <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.2em] font-semibold text-slate-400 flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse" /> Prévia ao vivo
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={limpar} data-testid="bo-limpar-button"><Eraser className="size-4" /> Limpar</Button>
            <Button size="sm" variant="outline" onClick={baixar} data-testid="bo-baixar-button"><Download className="size-4" /> .txt</Button>
            <Button size="sm" onClick={copiar} data-testid="bo-copiar-button" className="bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-95 transition-transform"><Copy className="size-4" /> Copiar B.O</Button>
          </div>
        </div>
        <pre
          data-testid="bo-preview"
          className="bg-terminal border border-slate-800 rounded-xl p-5 font-mono text-[13px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words max-h-[calc(100vh-9rem)] overflow-y-auto shadow-2xl shadow-blue-950/40"
        >
          {boText}
        </pre>
      </aside>
    </div>
  );
}
