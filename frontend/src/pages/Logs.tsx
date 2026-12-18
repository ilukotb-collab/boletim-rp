import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { ClipboardList, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type AuditLog = {
  id: string;
  action: string;
  category: string;
  description: string;
  username: string;
  nome: string;
  created_at: string;
  details?: Record<string, unknown>;
};

const categoryLabel: Record<string, string> = {
  guarnicoes: "Guarnições", viaturas: "Viaturas", policiais: "Policiais", suspeitos: "Suspeitos",
  veiculos: "Veículos", "tipos-ocorrencia": "Tipos de ocorrência", materiais: "Materiais",
  "material-grupos": "Grupos de materiais", "situacoes-veiculo": "Situações de veículo", boletim: "Boletim",
};

const actionLabel: Record<string, string> = {
  bo_gerado: "B.O gerado/exportado",
  cadastro_criado: "Cadastro criado",
  cadastro_editado: "Cadastro editado",
  cadastro_excluido: "Cadastro excluído",
};

export default function Logs() {
  const logs = useQuery({ queryKey: ["logs"], queryFn: () => apiGet<AuditLog[]>("/logs"), staleTime: 15_000 });
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Auditoria administrativa</p>
          <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1 flex items-center gap-3"><ClipboardList className="size-8 text-amber-400" /> Logs</h1>
          <p className="text-slate-400 mt-2">Registro de quem gerou B.O.s e de quem criou, editou ou excluiu cadastros.</p>
        </div>
        <Button variant="outline" onClick={() => void logs.refetch()} disabled={logs.isFetching}><RefreshCw className={`size-4 ${logs.isFetching ? "animate-spin" : ""}`} /> Atualizar</Button>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2 overflow-x-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Data / Hora</TableHead><TableHead>Usuário</TableHead><TableHead>Ação</TableHead><TableHead>Detalhes</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {logs.isLoading && <TableRow><TableCell colSpan={4} className="text-slate-500">Carregando registros…</TableCell></TableRow>}
            {logs.isError && <TableRow><TableCell colSpan={4} className="text-red-300">Não foi possível carregar os logs.</TableCell></TableRow>}
            {logs.data?.length === 0 && <TableRow><TableCell colSpan={4} className="text-slate-500">Nenhum registro encontrado.</TableCell></TableRow>}
            {(logs.data ?? []).map((log) => {
              const d = log.details ?? {};
              const payload = (d.depois ?? d.dados ?? d.antes) as Record<string, unknown> | undefined;
              const detail = log.action === "bo_gerado"
                ? [d.guarnicao, d.viatura, d.formato].filter(Boolean).join(" · ")
                : payload ? Object.entries(payload).filter(([key, value]) => key !== "id" && value !== "" && value !== null && value !== undefined).map(([key, value]) => `${key}: ${String(value)}`).join(" · ") : String(d.registro_id ?? "");
              return <TableRow key={log.id}>
                <TableCell className="whitespace-nowrap text-slate-300">{new Date(log.created_at).toLocaleString("pt-BR")}</TableCell>
                <TableCell><div className="font-semibold">{log.nome || log.username}</div><div className="text-xs text-slate-500">@{log.username}</div></TableCell>
                <TableCell><div>{actionLabel[log.action] ?? log.description}</div><div className="text-xs text-slate-500">{categoryLabel[log.category] ?? log.category}</div></TableCell>
                <TableCell className="text-slate-400">{detail || log.description}</TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
