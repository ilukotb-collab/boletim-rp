import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type AuditLog = {
  id: string;
  action: string;
  category: string;
  description: string;
  actor_name: string;
  actor_username: string;
  created_at: string;
  extra?: { unidade?: string; tipo?: string; prefixo?: string };
};

export default function Logs() {
  const logs = useQuery({ queryKey: ["logs"], queryFn: () => apiGet<AuditLog[]>("/logs") });
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Auditoria administrativa</p>
        <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1">Logs do sistema</h1>
        <p className="text-slate-400 mt-2">Histórico de cadastros, alterações, exclusões e geração de B.O. Visível somente para administradores.</p>
      </div>
      <Card className="border-slate-800 bg-slate-900/60">
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Data</TableHead><TableHead>Usuário</TableHead><TableHead>Ação</TableHead><TableHead>Descrição</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {(logs.data ?? []).map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap">{new Date(log.created_at).toLocaleString("pt-BR")}</TableCell>
                  <TableCell>{log.actor_name} <span className="text-slate-500">(@{log.actor_username})</span></TableCell>
                  <TableCell>{log.action}</TableCell>
                  <TableCell>{log.description}{log.extra && [log.extra.unidade, log.extra.tipo, log.extra.prefixo].filter(Boolean).length > 0
                    ? ` · ${[log.extra.unidade, log.extra.tipo, log.extra.prefixo].filter(Boolean).join(" / ")}` : ""}</TableCell>
                </TableRow>
              ))}
              {!logs.isLoading && !(logs.data ?? []).length && <TableRow><TableCell colSpan={4} className="text-center text-slate-500">Nenhum registro encontrado.</TableCell></TableRow>}
              {logs.isError && <TableRow><TableCell colSpan={4} className="text-center text-red-400">Não foi possível carregar os logs.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
