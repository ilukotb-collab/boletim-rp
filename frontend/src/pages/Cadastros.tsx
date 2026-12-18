import { Fragment, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { apiDelete } from "@/lib/api";
import { REGISTRIES, useRegistry, type RegistryConfig } from "@/lib/registries";
import { RefLabel, RegistryForm } from "@/components/registry";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function RegistryPanel({ config }: { config: RegistryConfig }) {
  const qc = useQueryClient();
  const { key, singular, fields } = config;
  const [edit, setEdit] = useState<{ id: string; values: Record<string, string> } | null>(null);
  const list = useRegistry(key);
  const rows = (list.data ?? []).slice();
  if (key === "guarnicoes") rows.sort((a, b) => a.corporacao.localeCompare(b.corporacao) || a.nome.localeCompare(b.nome));

  const del = useMutation({
    mutationFn: (id: string) => apiDelete(`/${key}/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: [key] }); toast(`${singular} removido(a)`); },
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <h3 className="font-heading font-black uppercase tracking-tight text-lg">
          {edit ? `Editar ${singular}` : `Novo(a) ${singular}`}
        </h3>
        <RegistryForm
          key={edit?.id ?? "new"}
          config={config}
          initial={edit?.values}
          editId={edit?.id}
          onSaved={() => setEdit(null)}
          onCancel={edit ? () => setEdit(null) : undefined}
        />
      </div>

      <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-slate-900/60 p-2 max-h-[70vh] overflow-y-auto">
        <Table data-testid={`${key}-table`}>
          <TableHeader>
            <TableRow>
              {fields.map((f) => <TableHead key={f.key} className="uppercase text-xs tracking-wider">{f.label}</TableHead>)}
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading && (
              <TableRow><TableCell colSpan={fields.length + 1} className="text-slate-500">Carregando…</TableCell></TableRow>
            )}
            {(list.isError || (list.data && list.data.length === 0)) && (
              <TableRow><TableCell colSpan={fields.length + 1} className="text-slate-500" data-testid={`${key}-empty`}>Nenhum registro ainda.</TableCell></TableRow>
            )}
            {!list.isError && rows.map((it, index) => (
              <Fragment key={it.id}>
              {key === "guarnicoes" && (index === 0 || rows[index - 1].corporacao !== it.corporacao) && (
                <TableRow className="bg-slate-950/80"><TableCell colSpan={fields.length + 1} className="text-amber-400 font-bold uppercase tracking-wider text-xs">{it.corporacao === "PM" ? "Polícia Militar (PM)" : it.corporacao === "PC" ? "Polícia Civil (PC)" : "Guarda Civil Municipal (GCM)"}</TableCell></TableRow>
              )}
              <TableRow data-testid={`${key}-row-${it.id}`}>
                {fields.map((f) => (
                  <TableCell key={f.key}>
                    {f.ref ? (
                      it[f.key] ? <RefLabel reg={f.ref} id={it[f.key]} /> : <span className="text-slate-600">—</span>
                    ) : f.options ? (
                      f.options.find((o) => o.value === it[f.key])?.label ?? it[f.key]
                    ) : (
                      it[f.key] || <span className="text-slate-600">—</span>
                    )}
                  </TableCell>
                ))}
                <TableCell className="text-right whitespace-nowrap">
                  <Button
                    size="icon-sm" variant="ghost" aria-label="Editar" data-testid={`${key}-edit-${it.id}`}
                    onClick={() => setEdit({ id: it.id, values: Object.fromEntries(fields.map((f) => [f.key, it[f.key] ?? ""])) })}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    size="icon-sm" variant="ghost" aria-label="Excluir" data-testid={`${key}-delete-${it.id}`}
                    className="text-red-400 hover:text-red-300"
                    onClick={() => del.mutate(it.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default function Cadastros() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Registros táticos</p>
        <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1">Cadastros</h1>
        <p className="text-slate-400 mt-2">Cadastre guarnições, viaturas (carro ou moto), policiais, suspeitos e seus veículos, tipos de ocorrência e materiais.</p>
      </div>
      <Tabs defaultValue="guarnicoes">
        <TabsList className="flex-wrap h-auto">
          {Object.values(REGISTRIES).map((c) => (
            <TabsTrigger key={c.key} value={c.key} data-testid={`tab-${c.key}`}>{c.title}</TabsTrigger>
          ))}
        </TabsList>
        {Object.values(REGISTRIES).map((c) => (
          <TabsContent key={c.key} value={c.key} className="pt-4">
            <RegistryPanel config={c} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
