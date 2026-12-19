import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock, Check, ChevronLeft, ChevronRight, Clipboard, Download,
  Eye, FileText, Filter, History as HistoryIcon, Search, ShieldCheck, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet } from "@/lib/api";
import { errorMessage, useMe } from "@/lib/auth";
import type { CodigoPenalGrupo } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface BoletimItem {
  id: string;
  titulo: string;
  cidade_id: string;
  cidade_nome: string;
  tipo_ocorrencia?: string;
  guarnicao?: string;
  viatura?: string;
  autor_nome: string;
  autor_username: string;
  created_at: string;
  ultima_acao_em?: string;
  ultima_origem?: "copiado" | "baixado";
  origens?: string[];
  total_acoes?: number | null;
  historico_migrado?: boolean;
}

interface BoletimDetail extends BoletimItem {
  texto: string;
}

interface HistoryResponse {
  items: BoletimItem[];
  total: number;
  pagina: number;
  limite: number;
}

const PAGE_SIZE = 25;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function saveTextFile(title: string, text: string) {
  const safeName = title.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 70) || "boletim";
  const blob = new Blob(["\uFEFF", text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${safeName}.txt`;
  anchor.style.position = "fixed";
  anchor.style.left = "-9999px";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function Historico() {
  const me = useMe();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [draft, setDraft] = useState(searchParams.get("q") ?? "");
  const [term, setTerm] = useState(searchParams.get("q") ?? "");
  const [city, setCity] = useState(searchParams.get("cidade_id") ?? "");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("abrir"));
  const [deleteTarget, setDeleteTarget] = useState<BoletimItem | null>(null);
  const isAdmin = me.data?.role === "admin";

  const cities = useQuery({
    queryKey: ["codigo-penal-grupos"],
    queryFn: () => apiGet<CodigoPenalGrupo[]>("/codigo-penal/grupos"),
  });
  const history = useQuery({
    queryKey: ["bo-historico", term, city, page],
    queryFn: () => {
      const params = new URLSearchParams({ limite: String(PAGE_SIZE), pagina: String(page) });
      if (term.trim()) params.set("q", term.trim());
      if (city) params.set("cidade_id", city);
      return apiGet<HistoryResponse>(`/bo/historico?${params.toString()}`);
    },
    enabled: isAdmin,
  });
  const detail = useQuery({
    queryKey: ["bo-historico-detalhe", selectedId],
    queryFn: () => apiGet<BoletimDetail>(`/bo/historico/${selectedId}`),
    enabled: isAdmin && Boolean(selectedId),
  });

  useEffect(() => {
    const requested = searchParams.get("abrir");
    if (requested && requested !== selectedId) setSelectedId(requested);
  }, [searchParams, selectedId]);

  const removeHistory = useMutation({
    mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/bo/historico/${id}`),
    onSuccess: async (_, deletedId) => {
      setDeleteTarget(null);
      if ((history.data?.items.length ?? 0) <= 1 && page > 1) {
        setPage((current) => Math.max(1, current - 1));
      }
      if (selectedId === deletedId) {
        setSelectedId(null);
        const next = new URLSearchParams(searchParams);
        next.delete("abrir");
        setSearchParams(next);
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["bo-historico"] }),
        qc.invalidateQueries({ queryKey: ["bo-historico-detalhe"] }),
        qc.invalidateQueries({ queryKey: ["dashboard-resumo"] }),
      ]);
      toast.success("B.O. removido do histórico.");
    },
    onError: (error) => toast.error(errorMessage(error, "Não foi possível excluir o B.O. do histórico.")),
  });

  const pages = useMemo(() => Math.max(1, Math.ceil((history.data?.total ?? 0) / PAGE_SIZE)), [history.data?.total]);
  if (me.data && !isAdmin) return <Navigate to="/" replace />;

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setTerm(draft);
    const next = new URLSearchParams();
    if (draft.trim()) next.set("q", draft.trim());
    if (city) next.set("cidade_id", city);
    setSearchParams(next);
  };

  const openDetail = (id: string) => {
    setSelectedId(id);
    const next = new URLSearchParams(searchParams);
    next.set("abrir", id);
    setSearchParams(next);
  };

  const closeDetail = (open: boolean) => {
    if (open) return;
    setSelectedId(null);
    const next = new URLSearchParams(searchParams);
    next.delete("abrir");
    setSearchParams(next);
  };

  const copyText = async () => {
    const text = detail.data?.texto;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Texto do B.O. copiado.");
    } catch {
      toast.error("Não foi possível copiar. Use o botão de download.");
    }
  };

  return (
    <div className="space-y-6">
      <section className="page-hero page-hero-with-image dashboard-hero animate-rise">
        <div className="page-hero-main">
          <div className="page-hero-eyebrow"><span className="page-hero-dot" /> ADMINISTRAÇÃO <span className="page-hero-eyebrow-divider">/</span> DOCUMENTOS</div>
          <h1 className="page-hero-title">Histórico <span>de B.O.s</span></h1>
          <p className="page-hero-description">Consulte os boletins já copiados ou baixados, confira a autoria e recupere o texto original.</p>
        </div>
        <div className="page-hero-meta dashboard-hero-meta">
          <div className="page-hero-meta-item"><span className="page-hero-meta-icon"><ShieldCheck className="size-4" /></span><span><strong>Acesso restrito</strong><small>Somente administradores</small></span></div>
          <div className="page-hero-meta-item"><span className="page-hero-meta-icon page-hero-meta-icon-gold"><HistoryIcon className="size-4" /></span><span><strong>Histórico consolidado</strong><small>Sem duplicar cópia e download</small></span></div>
        </div>
      </section>

      <section className="dashboard-panel">
        <form className="history-filters" onSubmit={submitSearch}>
          <div className="history-search-field">
            <label htmlFor="bo-history-search">Pesquisar boletins</label>
            <div className="relative">
              <Search className="history-search-icon size-4" />
              <Input id="bo-history-search" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Título, autor ou trecho do histórico…" className="pl-10" />
            </div>
          </div>
          <div className="history-filter-action">
            <span className="history-filter-label"><Filter className="size-3.5" /> Filtro</span>
            <Select value={city || "todas"} onValueChange={(value) => { setCity(value === "todas" ? "" : value); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-[220px]"><SelectValue placeholder="Todas as cidades" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as cidades</SelectItem>
                {(cities.data ?? []).map((item) => (
                  <SelectItem key={item.id} value={item.id}>{item.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="history-search-button gap-2"><Search className="size-4" /> Pesquisar</Button>
        </form>
      </section>

      <section className="dashboard-panel">
        <div className="dashboard-panel-heading history-table-heading">
          <div>
            <p className="dashboard-kicker">ARQUIVO OPERACIONAL</p>
            <h2>Boletins registrados</h2>
            <p>{history.data ? `${history.data.total.toLocaleString("pt-BR")} registro(s) encontrado(s)` : "Lista de documentos gerados no sistema"}</p>
          </div>
          <div className="history-result-icon"><FileText className="size-5" /></div>
        </div>
        <div className="overflow-x-auto">
          <Table data-testid="bo-history-table">
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Documento</TableHead>
                <TableHead>Responsável</TableHead>
                <TableHead>Cidade</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.isLoading && <TableRow><TableCell colSpan={5} className="py-10 text-center text-slate-500">Carregando histórico…</TableCell></TableRow>}
              {history.isError && <TableRow><TableCell colSpan={5} className="py-10 text-center text-red-300">Não foi possível carregar o histórico.</TableCell></TableRow>}
              {!history.isLoading && !history.isError && (history.data?.items ?? []).length === 0 && (
                <TableRow><TableCell colSpan={5} className="py-10 text-center text-slate-500">Nenhum boletim encontrado com esses filtros.</TableCell></TableRow>
              )}
              {(history.data?.items ?? []).map((item) => (
                <TableRow key={item.id} data-testid={`bo-history-row-${item.id}`}>
                  <TableCell className="whitespace-nowrap text-xs text-slate-400"><span className="inline-flex items-center gap-1.5"><CalendarClock className="size-3.5" />{formatDate(item.created_at)}</span></TableCell>
                  <TableCell className="min-w-[220px]"><div className="font-medium text-slate-100">{item.titulo}</div><div className="mt-1 text-[10px] uppercase tracking-wider text-slate-500">{item.tipo_ocorrencia || (item.historico_migrado ? "Classificação antiga não disponível" : "Tipo não informado")} · {item.historico_migrado ? `Histórico anterior${(item.total_acoes ?? 0) > 0 ? ` · ${item.total_acoes} ação(ões) novas` : " consolidado"}` : `${item.total_acoes ?? 1} ação(ões) · ${(item.origens ?? [item.ultima_origem]).filter(Boolean).join(" / ") || "Registro"}`}</div></TableCell>
                  <TableCell><div className="text-sm">{item.autor_nome}</div><div className="text-xs text-slate-500">@{item.autor_username || "—"}</div></TableCell>
                  <TableCell className="text-sm text-slate-400">{item.cidade_nome || "Não identificada"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => openDetail(item.id)} className="gap-1.5" data-testid={`bo-history-view-${item.id}`}>
                        <Eye className="size-4" /><span className="hidden sm:inline">Visualizar</span>
                      </Button>
                      {isAdmin && (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="destructive"
                          aria-label={`Excluir ${item.titulo} do histórico`}
                          title="Excluir do histórico"
                          onClick={() => setDeleteTarget(item)}
                          disabled={removeHistory.isPending}
                          data-testid={`bo-history-delete-${item.id}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="history-pagination">
          <span>Página {page} de {pages}</span>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={page <= 1 || history.isFetching} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft className="size-4" /> Anterior</Button>
            <Button type="button" size="sm" variant="outline" disabled={page >= pages || history.isFetching} onClick={() => setPage((value) => Math.min(pages, value + 1))}>Próxima <ChevronRight className="size-4" /></Button>
          </div>
        </div>
      </section>

      <Dialog open={Boolean(selectedId)} onOpenChange={closeDetail}>
        <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading uppercase tracking-tight flex items-center gap-2"><FileText className="size-5 text-amber-400" /> Detalhes do boletim</DialogTitle>
          </DialogHeader>
          {detail.isLoading && <p className="py-8 text-sm text-slate-500">Carregando documento…</p>}
          {detail.isError && <p className="py-8 text-sm text-red-300">Não foi possível carregar este boletim.</p>}
          {detail.data && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="history-detail-meta"><span>Data do registro</span><strong>{formatDate(detail.data.created_at)}</strong></div>
                <div className="history-detail-meta"><span>Responsável</span><strong>{detail.data.autor_nome}</strong></div>
                <div className="history-detail-meta"><span>Cidade</span><strong>{detail.data.cidade_nome || "Não identificada"}</strong></div>
                <div className="history-detail-meta"><span>Tipo de ocorrência</span><strong>{detail.data.tipo_ocorrencia || (detail.data.historico_migrado ? "Não disponível no legado" : "Não informado")}</strong></div>
                <div className="history-detail-meta"><span>Origem</span><strong>{detail.data.historico_migrado ? `Histórico antigo não detalhado${(detail.data.origens ?? []).length ? ` · ações novas: ${detail.data.origens!.join(" / ")}` : ""}` : (detail.data.origens ?? [detail.data.ultima_origem]).filter(Boolean).join(" / ") || "Registro"}</strong></div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="font-semibold">{detail.data.titulo}</h3><p className="text-xs text-slate-500">{detail.data.historico_migrado ? `Importado dos logs anteriores · ${detail.data.total_acoes ?? 0} ação(ões) novas após a atualização` : `${detail.data.total_acoes ?? 1} ação(ões) registradas`}</p></div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => void copyText()} className="gap-1.5"><Clipboard className="size-4" /> Copiar texto</Button>
                  <Button type="button" size="sm" onClick={() => saveTextFile(detail.data!.titulo, detail.data!.texto)} className="gap-1.5"><Download className="size-4" /> Baixar TXT</Button>
                </div>
              </div>
              <pre className="history-document-text">{detail.data.texto}</pre>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open && !removeHistory.isPending) setDeleteTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-300">
              <Trash2 className="size-5" /> Excluir B.O. do histórico?
            </DialogTitle>
            <DialogDescription>
              O registro <strong className="text-foreground">{deleteTarget?.titulo || "selecionado"}</strong> deixará de aparecer no histórico e nos indicadores do painel. Esta ação não pode ser desfeita.
              O evento de exclusão ficará registrado nos logs administrativos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} disabled={removeHistory.isPending}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => { if (deleteTarget) removeHistory.mutate(deleteTarget.id); }}
              disabled={!deleteTarget || removeHistory.isPending}
              data-testid="bo-history-confirm-delete"
            >
              <Trash2 className="size-4" /> {removeHistory.isPending ? "Excluindo…" : "Excluir definitivamente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <p className="dashboard-footnote"><Check className="inline size-3.5 mr-1" /> O histórico mostra o texto efetivamente copiado ou baixado. Ações repetidas sobre o mesmo conteúdo são reunidas em um único registro.</p>
    </div>
  );
}
