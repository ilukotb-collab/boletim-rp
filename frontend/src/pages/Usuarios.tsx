import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, KeyRound, Pencil, Trash2, UserPlus, X } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errorMessage, useMe, type CadastroSolicitacao, type Usuario, type UsuarioCreate, type UsuarioUpdate } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const ROLES = { policial: "Policial", admin: "Administrador" } as const;
type Role = keyof typeof ROLES;

interface FormState { username: string; nome: string; password: string; role: Role; ativo: boolean }
const EMPTY: FormState = { username: "", nome: "", password: "", role: "policial", ativo: true };

function L({ children }: { children: React.ReactNode }) {
  return <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">{children}</Label>;
}

export default function Usuarios() {
  const me = useMe();
  const qc = useQueryClient();
  const [f, setF] = useState<FormState>(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const isAdmin = me.data?.role === "admin";
  const list = useQuery({ queryKey: ["usuarios"], queryFn: () => apiGet<Usuario[]>("/usuarios"), enabled: isAdmin });
  const pending = useQuery({ queryKey: ["solicitacoes-cadastro"], queryFn: () => apiGet<CadastroSolicitacao[]>("/solicitacoes-cadastro"), enabled: isAdmin });

  const approve = useMutation({
    mutationFn: (id: string) => apiPost<Usuario>(`/solicitacoes-cadastro/${id}/aprovar`),
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ["usuarios"] });
      qc.invalidateQueries({ queryKey: ["solicitacoes-cadastro"] });
      toast.success(`Cadastro de ${u.username} aprovado`);
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível aprovar o cadastro.")),
  });
  const reject = useMutation({
    mutationFn: (id: string) => apiDelete(`/solicitacoes-cadastro/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["solicitacoes-cadastro"] });
      toast.success("Solicitação rejeitada");
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível rejeitar a solicitação.")),
  });

  const reset = () => { setF(EMPTY); setEditId(null); };
  const save = useMutation({
    mutationFn: () =>
      editId
        ? apiPut<Usuario>(`/usuarios/${editId}`, { nome: f.nome, role: f.role, ativo: f.ativo, password: f.password } satisfies UsuarioUpdate)
        : apiPost<Usuario>("/usuarios", { username: f.username, password: f.password, nome: f.nome, role: f.role } satisfies UsuarioCreate),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["usuarios"] });
      toast.success(editId ? "Usuário atualizado" : `Usuário ${f.username} criado`);
      reset();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete(`/usuarios/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["usuarios"] }); toast("Usuário removido"); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (me.data && !isAdmin) return <Navigate to="/" replace />;

  const valid = editId ? !f.password || f.password.length >= 6 : f.username.length >= 3 && f.password.length >= 6;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Administração</p>
        <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1">Usuários</h1>
        <p className="text-slate-400 mt-2">Crie usuários diretamente ou aprove solicitações de cadastro. Somente contas aprovadas conseguem acessar o conteúdo.</p>
      </div>
      <section className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-4 md:p-5 space-y-3" data-testid="solicitacoes-cadastro-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading font-bold uppercase tracking-tight text-lg">Solicitações de cadastro</h2>
            <p className="text-sm text-slate-400">Aprove os pedidos para liberar o acesso ao sistema. Contas aprovadas recebem perfil Policial.</p>
          </div>
          <Badge className="bg-amber-500/20 text-amber-300">{pending.data?.length ?? 0} pendente(s)</Badge>
        </div>
        {pending.isLoading ? (
          <p className="text-sm text-slate-500">Carregando solicitações…</p>
        ) : pending.isError ? (
          <p className="text-sm text-red-400">Não foi possível carregar as solicitações.</p>
        ) : (pending.data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma solicitação aguardando aprovação.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table data-testid="solicitacoes-cadastro-table">
              <TableHeader>
                <TableRow>
                  <TableHead className="uppercase text-xs tracking-wider">Nome</TableHead>
                  <TableHead className="uppercase text-xs tracking-wider">Login desejado</TableHead>
                  <TableHead className="uppercase text-xs tracking-wider">Solicitado em</TableHead>
                  <TableHead className="w-36" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(pending.data ?? []).map((r) => (
                  <TableRow key={r.id} data-testid={`solicitacao-row-${r.username}`}>
                    <TableCell>{r.nome}</TableCell>
                    <TableCell className="font-mono">{r.username}</TableCell>
                    <TableCell className="text-slate-400 text-xs">{r.created_at ? new Date(r.created_at).toLocaleString("pt-BR") : "—"}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button size="sm" onClick={() => approve.mutate(r.id)} disabled={approve.isPending || reject.isPending} data-testid={`solicitacao-aprovar-${r.username}`}>
                        <Check className="size-4" /> Aprovar
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Rejeitar solicitação" className="text-red-400 hover:text-red-300" onClick={() => { if (window.confirm(`Rejeitar a solicitação de ${r.username}?`)) reject.mutate(r.id); }} disabled={approve.isPending || reject.isPending} data-testid={`solicitacao-rejeitar-${r.username}`}>
                        <Trash2 className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          className="lg:col-span-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4"
          onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}
          data-testid="usuario-form"
        >
          <h3 className="font-heading font-black uppercase tracking-tight text-lg">{editId ? `Editar ${f.username}` : "Novo usuário"}</h3>
          <div>
            <L>Login (usuário)</L>
            <Input data-testid="usuario-username-input" placeholder="sd.silva" value={f.username} disabled={!!editId} onChange={(e) => setF({ ...f, username: e.target.value.trim() })} />
            {!editId && <p className="text-[11px] text-slate-500 mt-1">Mín. 3 caracteres: letras, números, ponto, - ou _</p>}
          </div>
          <div>
            <L>Nome</L>
            <Input data-testid="usuario-nome-input" placeholder="Sd PM Silva" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          </div>
          <div>
            <L>{editId ? "Nova senha (deixe vazio para manter)" : "Senha"}</L>
            <Input data-testid="usuario-password-input" type="text" placeholder="mín. 6 caracteres" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </div>
          <div>
            <L>Perfil</L>
            <Select value={f.role} onValueChange={(v: string) => setF({ ...f, role: v as Role })}>
              <SelectTrigger className="w-full" data-testid="usuario-role-select"><SelectValue>{(v) => ROLES[v as Role]}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="policial">Policial</SelectItem>
                <SelectItem value="admin">Administrador</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {editId && (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox data-testid="usuario-ativo-checkbox" checked={f.ativo} onCheckedChange={(v) => setF({ ...f, ativo: Boolean(v) })} />
              Acesso ativo
            </label>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={!valid || save.isPending} data-testid="usuario-save-button">
              {editId ? <KeyRound className="size-4" /> : <UserPlus className="size-4" />} {editId ? "Salvar" : "Criar usuário"}
            </Button>
            {editId && <Button type="button" variant="ghost" onClick={reset} data-testid="usuario-cancel-button"><X className="size-4" /> Cancelar</Button>}
          </div>
        </form>

        <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-slate-900/60 p-2">
          <Table data-testid="usuarios-table">
            <TableHeader>
              <TableRow>
                <TableHead className="uppercase text-xs tracking-wider">Login</TableHead>
                <TableHead className="uppercase text-xs tracking-wider">Nome</TableHead>
                <TableHead className="uppercase text-xs tracking-wider">Perfil</TableHead>
                <TableHead className="uppercase text-xs tracking-wider">Status</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.isLoading && <TableRow><TableCell colSpan={5} className="text-slate-500">Carregando…</TableCell></TableRow>}
              {list.isError && <TableRow><TableCell colSpan={5} className="text-slate-500">Não foi possível carregar.</TableCell></TableRow>}
              {!list.isError && (list.data ?? []).map((u) => (
                <TableRow key={u.id} data-testid={`usuario-row-${u.username}`}>
                  <TableCell className="font-mono">{u.username}</TableCell>
                  <TableCell>{u.nome || <span className="text-slate-600">—</span>}</TableCell>
                  <TableCell>
                    <Badge className={u.role === "admin" ? "bg-amber-500/20 text-amber-300" : "bg-blue-500/20 text-blue-200"}>{ROLES[u.role]}</Badge>
                  </TableCell>
                  <TableCell className={u.ativo ? "text-emerald-400" : "text-red-400"}>{u.ativo ? "Ativo" : "Bloqueado"}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      size="icon-sm" variant="ghost" aria-label="Editar" data-testid={`usuario-edit-${u.username}`}
                      onClick={() => { setEditId(u.id); setF({ username: u.username, nome: u.nome, password: "", role: u.role, ativo: u.ativo }); }}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    {u.id !== me.data?.id && (
                      <Button
                        size="icon-sm" variant="ghost" aria-label="Excluir" data-testid={`usuario-delete-${u.username}`}
                        className="text-red-400 hover:text-red-300"
                        onClick={() => { if (window.confirm(`Remover o usuário ${u.username}?`)) del.mutate(u.id); }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
