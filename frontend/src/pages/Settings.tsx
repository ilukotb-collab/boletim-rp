import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen, FileText, Plus, Save, Sparkles, Trash2, Users as UsersIcon, Pencil, X } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errorMessage, useMe } from "@/lib/auth";
import type { Artigo, CodigoPenalGrupo } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import Usuarios from "@/pages/Usuarios";
import Logs from "@/pages/Logs";

type SettingsTab = "codigo" | "logs" | "usuarios";
type ArticleForm = { art: string; crime: string; multa: string; pena: string; fianca: boolean; detalhes: string };
const EMPTY_ARTICLE: ArticleForm = { art: "", crime: "", multa: "0", pena: "0", fianca: false, detalhes: "" };

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <div className={className}><Label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</Label>{children}</div>;
}

function CodigoPenalSettings() {
  const qc = useQueryClient();
  const groups = useQuery({ queryKey: ["codigo-penal-grupos"], queryFn: () => apiGet<CodigoPenalGrupo[]>("/codigo-penal/grupos") });
  const [storedGroupId, setStoredGroupId] = useState(() => window.localStorage.getItem("bo:codigo-penal-grupo") ?? "");
  const activeGroupId = groups.data?.some((g) => g.id === storedGroupId)
    ? storedGroupId
    : groups.data?.find((g) => g.nome.toLocaleLowerCase("pt-BR") === "pirituba")?.id ?? groups.data?.[0]?.id ?? "";
  const group = groups.data?.find((g) => g.id === activeGroupId);
  const [groupName, setGroupName] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [article, setArticle] = useState<ArticleForm>(EMPTY_ARTICLE);
  const [editingArt, setEditingArt] = useState<string | null>(null);
  const [importText, setImportText] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [replaceImport, setReplaceImport] = useState(false);

  useEffect(() => {
    if (activeGroupId && activeGroupId !== storedGroupId) {
      setStoredGroupId(activeGroupId);
      window.localStorage.setItem("bo:codigo-penal-grupo", activeGroupId);
    }
  }, [activeGroupId, storedGroupId]);
  useEffect(() => {
    setGroupName(group?.nome ?? "");
    setArticle(EMPTY_ARTICLE);
    setEditingArt(null);
  }, [group?.id, group?.nome]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["codigo-penal-grupos"] });
    qc.invalidateQueries({ queryKey: ["codigo-penal"] });
  };

  const createGroup = useMutation({
    mutationFn: () => apiPost<CodigoPenalGrupo>("/codigo-penal/grupos", { nome: newGroupName.trim() }),
    onSuccess: async (created) => {
      await qc.invalidateQueries({ queryKey: ["codigo-penal-grupos"] });
      setStoredGroupId(created.id);
      window.localStorage.setItem("bo:codigo-penal-grupo", created.id);
      setNewGroupName("");
      qc.invalidateQueries({ queryKey: ["codigo-penal"] });
      toast.success(`Grupo ${created.nome} criado.`);
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível criar o grupo.")),
  });

  const saveGroup = useMutation({
    mutationFn: (payload: { nome: string; artigos: Artigo[] }) =>
      apiPut<CodigoPenalGrupo>(`/codigo-penal/grupos/${activeGroupId}`, payload),
    onSuccess: () => { refresh(); toast.success("Código penal salvo."); },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível salvar o código penal.")),
  });

  const deleteGroup = useMutation({
    mutationFn: () => apiDelete(`/codigo-penal/grupos/${activeGroupId}`),
    onSuccess: () => {
      const next = groups.data?.find((item) => item.id !== activeGroupId);
      setStoredGroupId(next?.id ?? "");
      if (next?.id) window.localStorage.setItem("bo:codigo-penal-grupo", next.id);
      refresh();
      toast.success("Grupo excluído.");
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível excluir o grupo.")),
  });

  const importAI = useMutation({
    mutationFn: async () => {
      const fileText = importFile ? await importFile.text() : "";
      const texto = (importText.trim() || fileText.trim());
      if (!texto) throw new Error("Selecione um arquivo de texto ou cole o conteúdo dos artigos.");
      return apiPost<{ ok: boolean; importados: number; total: number }>(
        `/codigo-penal/grupos/${activeGroupId}/importar-ia`,
        { texto, substituir: replaceImport },
      );
    },
    onSuccess: (result) => {
      refresh();
      setImportText("");
      setImportFile(null);
      const fileInput = document.getElementById("penal-import-file") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      toast.success(`${result.importados} artigo(s) importado(s). Total no grupo: ${result.total}.`);
    },
    onError: (e) => toast.error(errorMessage(e, "A IA não conseguiu importar os artigos.")),
  });

  const resetArticle = () => { setArticle(EMPTY_ARTICLE); setEditingArt(null); };
  const submitArticle = (event: FormEvent) => {
    event.preventDefault();
    if (!group) return;
    const value: Artigo = {
      art: article.art.trim(), crime: article.crime.trim(), multa: Number(article.multa) || 0,
      pena: Number(article.pena) || 0, fianca: article.fianca, detalhes: article.detalhes.trim(),
    };
    const duplicated = group.artigos.some((item) => item.art.toLocaleLowerCase("pt-BR") === value.art.toLocaleLowerCase("pt-BR") && item.art !== editingArt);
    if (duplicated) { toast.error("Já existe um artigo com esse número neste grupo."); return; }
    const nextArticles = editingArt
      ? group.artigos.map((item) => item.art === editingArt ? value : item)
      : [...group.artigos, value];
    saveGroup.mutate({ nome: groupName.trim() || group.nome, artigos: nextArticles }, { onSuccess: resetArticle });
  };

  const editArticle = (item: Artigo) => {
    setEditingArt(item.art);
    setArticle({ art: item.art, crime: item.crime, multa: String(item.multa), pena: String(item.pena), fianca: item.fianca, detalhes: item.detalhes });
    document.getElementById("penal-article-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const removeArticle = (art: string) => {
    if (!group) return;
    saveGroup.mutate({ nome: group.nome, artigos: group.artigos.filter((item) => item.art !== art) });
  };

  if (groups.isError) return <p className="rounded-lg border border-red-500/30 bg-red-950/20 p-4 text-sm text-red-300">Não foi possível carregar os grupos de código penal.</p>;

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-xl font-black uppercase tracking-tight"><BookOpen className="size-5 text-amber-400" /> Códigos penais por cidade</h2>
            <p className="mt-1 text-sm text-slate-400">Cada grupo possui seus próprios artigos. O B.O e a IA usam a cidade selecionada na tela de geração.</p>
          </div>
          <span className="rounded-md border border-blue-500/30 bg-blue-950/30 px-2 py-1 text-xs text-blue-200">{group?.artigos.length ?? 0} artigo(s)</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
          <Field label="Grupo ativo">
            <select
              value={activeGroupId}
              onChange={(e) => { setStoredGroupId(e.target.value); window.localStorage.setItem("bo:codigo-penal-grupo", e.target.value); }}
              className="h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
              disabled={groups.isLoading}
            >
              {(groups.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select>
          </Field>
          <Field label="Nome do grupo selecionado">
            <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} disabled={!group} />
          </Field>
          <Button type="button" variant="outline" disabled={!group || saveGroup.isPending || groupName.trim().length < 2} onClick={() => saveGroup.mutate({ nome: groupName.trim(), artigos: group?.artigos ?? [] })}>
            <Save className="size-4" /> Salvar nome
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <Field label="Adicionar nova cidade / servidor">
            <Input placeholder="Ex.: Cidade Nova" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
          </Field>
          <Button type="button" onClick={() => createGroup.mutate()} disabled={newGroupName.trim().length < 2 || createGroup.isPending}>
            <Plus className="size-4" /> Criar grupo
          </Button>
        </div>
        <div className="flex justify-end">
          <Button type="button" variant="ghost" className="text-red-300 hover:text-red-200" disabled={!group || (groups.data?.length ?? 0) <= 1 || deleteGroup.isPending} onClick={() => {
            if (window.confirm(`Excluir o grupo ${group?.nome} e todos os artigos dele?`)) deleteGroup.mutate();
          }}>
            <Trash2 className="size-4" /> Excluir grupo
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div>
          <h3 className="font-heading text-lg font-black uppercase tracking-tight">Cadastro manual de artigo</h3>
          <p className="mt-1 text-sm text-slate-400">Adicione ou edite um artigo individualmente no grupo {group?.nome ?? "selecionado"}.</p>
        </div>
        <form id="penal-article-form" className="space-y-3" onSubmit={submitArticle}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Artigo / Código"><Input required placeholder="Ex.: 155§2" value={article.art} onChange={(e) => setArticle((f) => ({ ...f, art: e.target.value }))} /></Field>
            <Field label="Nome do crime"><Input required placeholder="Ex.: Furto Qualificado" value={article.crime} onChange={(e) => setArticle((f) => ({ ...f, crime: e.target.value }))} /></Field>
            <Field label="Multa (R$)"><Input type="number" min="0" step="0.01" value={article.multa} onChange={(e) => setArticle((f) => ({ ...f, multa: e.target.value }))} /></Field>
            <Field label="Pena (meses)"><Input type="number" min="0" step="1" value={article.pena} onChange={(e) => setArticle((f) => ({ ...f, pena: e.target.value }))} /></Field>
          </div>
          <Field label="Detalhes / Regras específicas"><Textarea rows={2} placeholder="Ex.: Até 5 unidades; condições para enquadramento..." value={article.detalhes} onChange={(e) => setArticle((f) => ({ ...f, detalhes: e.target.value }))} /></Field>
          <label className="flex items-center gap-2 text-sm text-slate-300"><Checkbox checked={article.fianca} onCheckedChange={(checked) => setArticle((f) => ({ ...f, fianca: Boolean(checked) }))} /> Crime afiançável</label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!group || saveGroup.isPending || !article.art.trim() || !article.crime.trim()}><Save className="size-4" /> {editingArt ? "Salvar alterações" : "Adicionar artigo"}</Button>
            {editingArt && <Button type="button" variant="ghost" onClick={resetArticle}><X className="size-4" /> Cancelar edição</Button>}
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="font-heading text-lg font-black uppercase tracking-tight">Artigos cadastrados</h3><p className="text-sm text-slate-400">Os artigos abaixo são os únicos considerados pela IA para este grupo.</p></div>
          <span className="text-xs text-slate-500">{group?.artigos.length ?? 0} registro(s)</span>
        </div>
        {!group?.artigos.length ? <p className="rounded-lg border border-dashed border-slate-700 p-5 text-sm text-slate-500">Este grupo ainda não possui artigos. Cadastre manualmente ou use a importação por IA abaixo.</p> : (
          <div className="max-h-[32rem] overflow-auto rounded-lg border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-950 text-xs uppercase tracking-wider text-slate-400"><tr><th className="p-3">Artigo</th><th className="p-3">Crime</th><th className="p-3">Detalhes</th><th className="p-3 text-right">Ações</th></tr></thead>
              <tbody>
                {[...(group?.artigos ?? [])].sort((a, b) => a.art.localeCompare(b.art, "pt-BR", { numeric: true })).map((item) => (
                  <tr key={item.art} className="border-t border-slate-800 align-top">
                    <td className="whitespace-nowrap p-3 font-mono text-amber-300">{item.art}</td>
                    <td className="p-3 font-medium">{item.crime}<div className="mt-1 text-xs text-slate-500">{item.pena} meses · R$ {item.multa} · {item.fianca ? "Afiançável" : "Sem fiança"}</div></td>
                    <td className="p-3 text-xs text-slate-400">{item.detalhes || "—"}</td>
                    <td className="whitespace-nowrap p-3 text-right">
                      <Button type="button" size="icon-sm" variant="ghost" aria-label={`Editar artigo ${item.art}`} onClick={() => editArticle(item)}><Pencil className="size-4" /></Button>
                      <Button type="button" size="icon-sm" variant="ghost" aria-label={`Excluir artigo ${item.art}`} className="text-red-300" disabled={saveGroup.isPending} onClick={() => {
                        if (window.confirm(`Excluir Art. ${item.art} — ${item.crime}?`)) removeArticle(item.art);
                      }}><Trash2 className="size-4" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-blue-500/30 bg-blue-950/10 p-5 space-y-4">
        <div className="flex items-center gap-2"><Sparkles className="size-5 text-amber-400" /><h3 className="font-heading text-lg font-black uppercase tracking-tight">Cadastrar código penal com IA</h3></div>
        <p className="text-sm text-slate-400">Envie um arquivo .txt/.md ou cole o bloco completo. A IA extrai os artigos e não deve completar informações ausentes com leis externas.</p>
        <Field label="Arquivo de texto (opcional)"><Input id="penal-import-file" type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" onChange={(e) => setImportFile(e.target.files?.[0] ?? null)} /></Field>
        {importFile && <p className="text-xs text-slate-400">Arquivo selecionado: {importFile.name}</p>}
        <Field label="Ou cole aqui o conteúdo do bloco de notas"><Textarea rows={6} placeholder={'Art. 1 — Nome do crime\nMulta: 500\nPena: 20 meses\nDetalhes: ...\n\nArt. 2 — Outro crime...'} value={importText} onChange={(e) => setImportText(e.target.value)} /></Field>
        <label className="flex items-start gap-2 text-sm text-slate-300"><Checkbox checked={replaceImport} onCheckedChange={(checked) => setReplaceImport(Boolean(checked))} /> <span>Substituir todos os artigos atuais pelos importados. Desmarcado: adicionar/atualizar pelo número do artigo e manter os demais.</span></label>
        <Button type="button" disabled={!group || (!importFile && !importText.trim()) || importAI.isPending} onClick={() => importAI.mutate()}>
          <Sparkles className="size-4" /> {importAI.isPending ? "Analisando arquivo com IA…" : "Importar artigos com IA"}
        </Button>
        <p className="text-[11px] text-slate-500">Confira os artigos após a importação. A IA pode interpretar formatos diferentes de maneira incompleta; os dados só entram neste grupo após a extração ser validada.</p>
      </section>
    </div>
  );
}

export default function Settings() {
  const me = useMe();
  const [tab, setTab] = useState<SettingsTab>("codigo");
  if (me.isLoading) return <div className="py-12 text-center text-sm text-slate-500">Verificando acesso…</div>;
  if (me.data && me.data.role !== "admin") return <Navigate to="/" replace />;
  if (me.isError) return <Navigate to="/" replace />;

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: "codigo", label: "Código Penal", icon: <BookOpen className="size-4" /> },
    { id: "logs", label: "Logs", icon: <FileText className="size-4" /> },
    { id: "usuarios", label: "Usuários", icon: <UsersIcon className="size-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-400">Administração do sistema</p>
        <h1 className="mt-1 font-heading text-4xl font-black uppercase tracking-tight md:text-5xl">Settings</h1>
        <p className="mt-2 text-slate-400">Gerencie códigos penais por cidade, usuários e registros administrativos.</p>
      </div>
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2" role="tablist" aria-label="Configurações">
        {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors ${tab === item.id ? "bg-blue-600/20 text-blue-200 ring-1 ring-blue-500/40" : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"}`}>{item.icon}{item.label}</button>)}
      </div>
      {tab === "codigo" && <CodigoPenalSettings />}
      {tab === "logs" && <Logs />}
      {tab === "usuarios" && <Usuarios />}
    </div>
  );
}
