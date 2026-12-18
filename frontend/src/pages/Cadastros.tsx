import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { apiDelete, apiPut } from "@/lib/api";
import { REGISTRIES, useRegistry, type Item, type RegistryConfig } from "@/lib/registries";
import { RefLabel, RegistryForm, RegistrySelect } from "@/components/registry";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function RegistryPanel({ config }: { config: RegistryConfig }) {
  const qc = useQueryClient();
  const { key, singular, fields } = config;
  const [edit, setEdit] = useState<{ id: string; values: Record<string, string> } | null>(null);
  const [corpFilter, setCorpFilter] = useState("TODAS");
  const list = useRegistry(key);
  const visibleItems = key === "guarnicoes" && corpFilter !== "TODAS"
    ? (list.data ?? []).filter((it) => it.corporacao === corpFilter)
    : list.data ?? [];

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
        {key === "guarnicoes" && (
          <div className="flex flex-wrap gap-2 px-2 pt-2 pb-3">
            {[ ["TODAS", "Todas"], ["PM", "PM"], ["PC", "PC"], ["GCM", "GCM"] ].map(([value, label]) => (
              <Button key={value} size="sm" variant={corpFilter === value ? "default" : "outline"} onClick={() => setCorpFilter(value)}>
                {label}
              </Button>
            ))}
          </div>
        )}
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
            {(list.isError || (list.data && visibleItems.length === 0)) && (
              <TableRow><TableCell colSpan={fields.length + 1} className="text-slate-500" data-testid={`${key}-empty`}>Nenhum registro para este filtro.</TableCell></TableRow>
            )}
            {!list.isError && visibleItems.map((it) => (
              <TableRow key={it.id} data-testid={`${key}-row-${it.id}`}>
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
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function PoliceOrganizer() {
  const qc = useQueryClient();
  const police = useRegistry("policiais");
  const guarnicoes = useRegistry("guarnicoes");
  const change = useMutation({
    mutationFn: ({ item, guarnicaoId }: { item: Item; guarnicaoId: string }) =>
      apiPut<Item>(`/policiais/${item.id}`, {
        nome: item.nome ?? "",
        patente: item.patente ?? "",
        id_rp: item.id_rp ?? "",
        guarnicao_id: guarnicaoId,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["policiais"] });
      toast.success("Policial vinculado à guarnição");
    },
    onError: () => toast.error("Não foi possível atualizar a guarnição do policial"),
  });

  const officers = police.data ?? [];
  const units = guarnicoes.data ?? [];
  const unassigned = officers.filter((p) => !p.guarnicao_id || !units.some((g) => g.id === p.guarnicao_id));
  const corpNames = [
    ["PM", "Polícia Militar"],
    ["PC", "Polícia Civil"],
    ["GCM", "Guarda Civil Municipal"],
  ] as const;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="font-heading font-black uppercase tracking-tight text-xl">Organizar policiais por guarnição</h2>
        <p className="text-sm text-slate-400 mt-1">Vincule cada policial à sua unidade. Essa organização controla quem aparece na seleção da equipe do B.O.</p>
      </div>
      {police.isLoading || guarnicoes.isLoading ? (
        <p className="text-sm text-slate-500">Carregando policiais e guarnições…</p>
      ) : officers.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">Nenhum policial cadastrado. Cadastre policiais na aba Policiais para organizá-los aqui.</div>
      ) : (
        <div className="space-y-6">
          {corpNames.map(([corp, title]) => {
            const corpUnits = units.filter((g) => g.corporacao === corp);
            const groups = corpUnits.map((g) => ({ unit: g, people: officers.filter((p) => p.guarnicao_id === g.id) })).filter((g) => g.people.length);
            if (!groups.length) return null;
            return (
              <section key={corp} className="space-y-3">
                <h3 className="font-heading font-bold uppercase tracking-wider text-amber-400">{title}</h3>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {groups.map(({ unit, people }) => (
                    <div key={unit.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <h4 className="font-semibold">{unit.nome}</h4>
                        <span className="text-xs text-slate-500">{people.length} policial(is)</span>
                      </div>
                      <div className="space-y-3">
                        {people.map((person) => (
                          <div key={person.id} className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(180px,0.9fr)] gap-2 items-center border-t border-slate-800 pt-3 first:border-0 first:pt-0">
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{[person.patente, person.nome].filter(Boolean).join(" ")}</p>
                              {person.id_rp && <p className="text-xs text-slate-500">ID {person.id_rp}</p>}
                            </div>
                            <RegistrySelect
                              reg="guarnicoes" testid={`organizar-policial-${person.id}`} value={person.guarnicao_id ?? ""}
                              onChange={(guarnicaoId) => change.mutate({ item: person, guarnicaoId })}
                              noAdd placeholder="Selecionar guarnição"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {unassigned.length > 0 && (
            <section className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-4 space-y-3">
              <div>
                <h3 className="font-heading font-bold uppercase tracking-wider text-amber-300">Sem guarnição definida</h3>
                <p className="text-xs text-slate-400 mt-1">Estes policiais ainda não estão vinculados a uma unidade.</p>
              </div>
              {unassigned.map((person) => (
                <div key={person.id} className="grid grid-cols-1 sm:grid-cols-[1fr_minmax(180px,0.9fr)] gap-2 items-center border-t border-slate-800 pt-3 first:border-0 first:pt-0">
                  <p className="text-sm font-medium">{[person.patente, person.nome].filter(Boolean).join(" ")}</p>
                  <RegistrySelect
                    reg="guarnicoes" testid={`organizar-policial-${person.id}`} value={person.guarnicao_id ?? ""}
                    onChange={(guarnicaoId) => change.mutate({ item: person, guarnicaoId })}
                    noAdd placeholder="Selecionar guarnição"
                  />
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export default function Cadastros() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Registros táticos</p>
        <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1">Cadastros</h1>
        <p className="text-slate-400 mt-2">Cadastre guarnições, viaturas, policiais, suspeitos, veículos, materiais e as patentes, classes e cargos de cada corporação.</p>
      </div>
      <Tabs defaultValue="guarnicoes">
        <TabsList className="flex-wrap h-auto">
          {Object.values(REGISTRIES).map((c) => (
            <TabsTrigger key={c.key} value={c.key} data-testid={`tab-${c.key}`}>{c.title}</TabsTrigger>
          ))}
          <TabsTrigger value="organizar" data-testid="tab-organizar">Organizar</TabsTrigger>
        </TabsList>
        {Object.values(REGISTRIES).map((c) => (
          <TabsContent key={c.key} value={c.key} className="pt-4">
            <RegistryPanel config={c} />
          </TabsContent>
        ))}
        <TabsContent value="organizar" className="pt-4">
          <PoliceOrganizer />
        </TabsContent>
      </Tabs>
    </div>
  );
}
