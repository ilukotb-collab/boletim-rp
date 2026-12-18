import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Eye, FileText, History } from "lucide-react";
import { apiGet } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type AuditLog = {
  id: string;
  event_type: string;
  entity: string;
  record_id: string;
  record_label: string;
  actor_id: string;
  actor_name: string;
  actor_username: string;
  created_at: string;
  details?: Record<string, unknown>;
};

const EVENT_LABELS: Record<string, string> = {
  cadastro_criado: "Cadastro criado",
  cadastro_atualizado: "Cadastro atualizado",
  cadastro_excluido: "Cadastro excluído",
  cadastro_aprovado: "Solicitação de cadastro aprovada",
  cadastro_rejeitado: "Solicitação de cadastro rejeitada",
  bo_gerado: "B.O gerado",
  codigo_penal_grupo_criado: "Grupo de código penal criado",
  codigo_penal_grupo_atualizado: "Grupo de código penal atualizado",
  codigo_penal_grupo_excluido: "Grupo de código penal excluído",
  codigo_penal_importado_ia: "Código penal importado com IA",
};

const ENTITY_LABELS: Record<string, string> = {
  guarnicoes: "Guarnições",
  viaturas: "Viaturas",
  policiais: "Policiais",
  hierarquia_policiais: "Patentes, classes e cargos",
  users: "Usuários",
  registration_requests: "Solicitações de cadastro",
  suspeitos: "Suspeitos",
  veiculos: "Veículos",
  tipos_ocorrencia: "Tipos de ocorrência",
  materiais: "Materiais",
  material_grupos: "Grupos de materiais",
  situacoes_veiculo: "Situações de veículo",
  boletins: "Boletim de ocorrência",
  codigo_penal_grupos: "Grupos de código penal",
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium" });
}

function LogDetails({ log }: { log: AuditLog }) {
  const text = typeof log.details?.texto === "string" ? log.details.texto : "";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <div><p className="text-xs uppercase text-slate-500">Autor</p><p>{log.actor_name} <span className="text-slate-500">(@{log.actor_username})</span></p></div>
        <div><p className="text-xs uppercase text-slate-500">Data</p><p>{formatDate(log.created_at)}</p></div>
        <div><p className="text-xs uppercase text-slate-500">Ação</p><p>{EVENT_LABELS[log.event_type] ?? log.event_type}</p></div>
        <div><p className="text-xs uppercase text-slate-500">Registro</p><p>{ENTITY_LABELS[log.entity] ?? log.entity} · {log.record_label}</p></div>
      </div>
      {text ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Texto do B.O registrado</h3>
            <span className="text-xs text-slate-500">{log.details?.origem === "baixado" ? "Arquivo baixado" : "Copiado"}</span>
          </div>
          <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed font-mono">{text}</pre>
        </div>
      ) : (
        <div className="space-y-2">
          <h3 className="font-semibold">Detalhes da alteração</h3>
          <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-relaxed font-mono">{JSON.stringify(log.details, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}

export default function Logs() {
  const me = useMe();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const isAdmin = me.data?.role === "admin";
  const logs = useQuery({
    queryKey: ["logs"],
    queryFn: () => apiGet<AuditLog[]>("/logs?limit=500"),
    enabled: isAdmin,
    refetchInterval: 60_000,
  });
  const detail = useQuery({
    queryKey: ["log-detail", selectedId],
    queryFn: () => apiGet<AuditLog>(`/logs/${selectedId}`),
    enabled: isAdmin && Boolean(selectedId),
  });

  if (me.data && !isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Acesso restrito · Administradores</p>
        <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1 flex items-center gap-3"><History className="size-8 text-amber-400" /> Logs do sistema</h1>
        <p className="text-slate-400 mt-2">Histórico de cadastros e autoria dos B.O copiados ou baixados. O texto do B.O não recebe informações adicionais.</p>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2 overflow-x-auto">
        <Table data-testid="logs-table">
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Autor</TableHead>
              <TableHead>Ação</TableHead>
              <TableHead>Registro</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.isLoading && <TableRow><TableCell colSpan={5} className="text-slate-500">Carregando logs…</TableCell></TableRow>}
            {logs.isError && <TableRow><TableCell colSpan={5} className="text-red-300">Não foi possível carregar os logs.</TableCell></TableRow>}
            {!logs.isLoading && !logs.isError && (logs.data ?? []).length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-slate-500">Nenhum registro encontrado.</TableCell></TableRow>
            )}
            {(logs.data ?? []).map((log) => (
              <TableRow key={log.id} data-testid={`log-row-${log.id}`}>
                <TableCell className="whitespace-nowrap text-xs text-slate-400">{formatDate(log.created_at)}</TableCell>
                <TableCell><div className="font-medium">{log.actor_name}</div><div className="text-xs text-slate-500">@{log.actor_username}</div></TableCell>
                <TableCell>{EVENT_LABELS[log.event_type] ?? log.event_type}</TableCell>
                <TableCell><div>{ENTITY_LABELS[log.entity] ?? log.entity}</div><div className="text-xs text-slate-500 truncate max-w-56">{log.record_label}</div></TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="outline" onClick={() => setSelectedId(log.id)} data-testid={`log-view-${log.id}`}>
                    <Eye className="size-4" /> Ver
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!selectedId} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-heading uppercase tracking-tight flex items-center gap-2"><FileText className="size-5 text-amber-400" /> Detalhes do log</DialogTitle></DialogHeader>
          {detail.isLoading ? <p className="text-sm text-slate-500">Carregando detalhes…</p> : detail.isError ? <p className="text-sm text-red-300">Não foi possível carregar este log.</p> : detail.data && <LogDetails log={detail.data} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
