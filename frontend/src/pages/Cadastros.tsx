import { Fragment, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Boxes, CarFront, Pencil, Shield, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPut } from "@/lib/api";
import { REGISTRIES, useRegistry, type Item, type RegistryConfig, type RegKey } from "@/lib/registries";
import { useActiveCity } from "@/lib/city";
import type { CodigoPenalGrupo } from "@/lib/types";
import { RefLabel, RegistryForm, RegistrySelect } from "@/components/registry";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type CadastroTabKey = RegKey | "organizar";

const REGISTRY_GROUPS = [
  {
    key: "equipes-pessoas",
    title: "Equipes e pessoas",
    description: "Guarnições, viaturas, efetivo, suspeitos e organização.",
    icon: Shield,
    items: [
      { key: "guarnicoes", title: "Guarnições" },
      { key: "viaturas", title: "Viaturas" },
      { key: "policiais", title: "Policiais" },
      { key: "suspeitos", title: "Suspeitos" },
      { key: "organizar", title: "Organizar policiais" },
    ],
  },
  {
    key: "veiculos-ocorrencias",
    title: "Veículos e ocorrências",
    description: "Veículos, situações e tipos de ocorrência.",
    icon: CarFront,
    items: [
      { key: "veiculos", title: "Veículos" },
      { key: "situacoes-veiculo", title: "Situações do veículo" },
      { key: "tipos-ocorrencia", title: "Tipos de ocorrência" },
    ],
  },
  {
    key: "recursos-estrutura",
    title: "Recursos e estrutura",
    description: "Materiais, grupos de materiais e hierarquia funcional.",
    icon: Boxes,
    items: [
      { key: "materiais", title: "Materiais" },
      { key: "material-grupos", title: "Grupos de materiais" },
      { key: "hierarquia-policiais", title: "Patentes, classes e cargos" },
    ],
  },
] as const;

function RegistryPanel({ config }: { config: RegistryConfig }) {
  const qc = useQueryClient();
  const { key, singular, fields } = config;
  const { activeCityId } = useActiveCity();
  const [edit, setEdit] = useState<{ id: string; values: Record<string, string> } | null>(null);
  const [corpFilter, setCorpFilter] = useState("TODAS");
  const list = useRegistry(key);
  const groupsByGuarnicao = key === "viaturas" || key === "policiais";
  const guarnicoes = useQuery({
    queryKey: ["guarnicoes"],
    queryFn: () => apiGet<Item[]>("/guarnicoes"),
    enabled: groupsByGuarnicao,
  });
  useEffect(() => { setEdit(null); }, [activeCityId, key]);
  const visibleItems = key === "guarnicoes" && corpFilter !== "TODAS"
    ? (list.data ?? []).filter((it) => it.corporacao === corpFilter)
    : list.data ?? [];

  const corpOrder: Record<string, number> = { PM: 0, PC: 1, GCM: 2 };
  const corpLabel: Record<string, string> = {
    PM: "Polícia Militar",
    PC: "Polícia Civil",
    GCM: "Guarda Civil Municipal",
  };
  const compareItems = (a: Item, b: Item) => {
    if (key === "viaturas") {
      return String(a.prefixo ?? "").localeCompare(String(b.prefixo ?? ""), "pt-BR", { numeric: true, sensitivity: "base" });
    }
    return String(a.patente ?? "").localeCompare(String(b.patente ?? ""), "pt-BR", { sensitivity: "base" })
      || String(a.nome ?? "").localeCompare(String(b.nome ?? ""), "pt-BR", { sensitivity: "base" });
  };
  const knownGuarnicaoIds = new Set((guarnicoes.data ?? []).map((unit) => unit.id));
  const groupedSections = groupsByGuarnicao && !guarnicoes.isLoading && !guarnicoes.isError
    ? [
        ...(guarnicoes.data ?? [])
          .slice()
          .sort((a, b) => (corpOrder[a.corporacao ?? ""] ?? 99) - (corpOrder[b.corporacao ?? ""] ?? 99)
            || String(a.nome ?? "").localeCompare(String(b.nome ?? ""), "pt-BR", { sensitivity: "base" }))
          .map((unit) => ({
            id: unit.id,
            title: unit.nome,
            corporation: unit.corporacao ?? "",
            items: visibleItems.filter((item) => item.guarnicao_id === unit.id).sort(compareItems),
          }))
          .filter((section) => section.items.length > 0),
        ...(() => {
          const withoutUnit = visibleItems.filter((item) => !item.guarnicao_id);
          const unknownUnit = visibleItems.filter((item) => Boolean(item.guarnicao_id) && !knownGuarnicaoIds.has(item.guarnicao_id));
          return [
            ...(withoutUnit.length ? [{ id: "__sem_guarnicao__", title: "Sem guarnição", corporation: "", items: withoutUnit.sort(compareItems) }] : []),
            ...(unknownUnit.length ? [{ id: "__guarnicao_nao_encontrada__", title: "Guarnição não encontrada", corporation: "", items: unknownUnit.sort(compareItems) }] : []),
          ];
        })(),
      ]
    : [];

  const del = useMutation({
    mutationFn: (id: string) => apiDelete(config.scope === "city" ? `/${key}/${id}?cidade_id=${encodeURIComponent(activeCityId)}` : `/${key}/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: [key] }); toast(`${singular} removido(a)`); },
  });

  const renderItemRow = (it: Item) => (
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
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {config.scope === "city" && !activeCityId ? <div className="lg:col-span-12 rounded-xl border border-amber-500/30 bg-amber-950/10 p-5 text-sm text-amber-200">Selecione uma cidade no topo para visualizar e administrar estes cadastros.</div> : null}
      <div className={`lg:col-span-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4 ${config.scope === "city" && !activeCityId ? "hidden" : ""}`}>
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

      <div className={`lg:col-span-8 rounded-xl border border-slate-800 bg-slate-900/60 p-2 max-h-[70vh] overflow-y-auto ${config.scope === "city" && !activeCityId ? "hidden" : ""}`}>
        {key === "guarnicoes" && (
          <div className="flex flex-wrap gap-2 px-2 pt-2 pb-3">
            {[ ["TODAS", "Todas"], ["PM", "PM"], ["PC", "PC"], ["GCM", "GCM"] ].map(([value, label]) => (
              <Button key={value} size="sm" variant={corpFilter === value ? "default" : "outline"} onClick={() => setCorpFilter(value)}>
                {label}
              </Button>
            ))}
          </div>
        )}
        {groupsByGuarnicao && (
          <div className="flex items-center justify-between gap-3 px-3 py-2 mb-1 rounded-lg bg-slate-950/50">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">Organização por guarnição</p>
              <p className="text-[11px] text-slate-500">Os registros estão separados pela unidade responsável.</p>
            </div>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300">{visibleItems.length} {key === "viaturas" ? "viatura(s)" : "policial(is)"}</span>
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
            {groupsByGuarnicao && !list.isLoading && guarnicoes.isLoading && (
              <TableRow><TableCell colSpan={fields.length + 1} className="text-slate-500">Carregando guarnições para organizar os registros…</TableCell></TableRow>
            )}
            {groupsByGuarnicao && guarnicoes.isError && visibleItems.length > 0 && (
              <TableRow><TableCell colSpan={fields.length + 1} className="text-amber-300">Não foi possível carregar as guarnições. Exibindo os registros sem agrupamento temporariamente.</TableCell></TableRow>
            )}
            {list.isError && (
              <TableRow><TableCell colSpan={fields.length + 1} className="text-red-300">Não foi possível carregar os registros. Atualize a página e tente novamente.</TableCell></TableRow>
            )}
            {!list.isError && visibleItems.length === 0 && (
              <TableRow><TableCell colSpan={fields.length + 1} className="text-slate-500" data-testid={`${key}-empty`}>Nenhum registro para este filtro.</TableCell></TableRow>
            )}
            {!list.isError && !groupsByGuarnicao && visibleItems.map(renderItemRow)}
            {!list.isError && groupsByGuarnicao && guarnicoes.isError && visibleItems.map(renderItemRow)}
            {!list.isError && groupsByGuarnicao && !guarnicoes.isLoading && !guarnicoes.isError && groupedSections.map((section) => (
              <Fragment key={section.id}>
                <TableRow className="border-y border-slate-700 bg-slate-800/80 hover:bg-slate-800/80">
                  <TableCell colSpan={fields.length + 1} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {section.corporation ? <span className="shrink-0 rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-amber-300">{section.corporation}</span> : null}
                        <strong className="truncate text-sm text-slate-100">{section.title}</strong>
                        {section.corporation && <span className="hidden text-xs text-slate-500 sm:inline">{corpLabel[section.corporation] ?? section.corporation}</span>}
                      </div>
                      <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300">{section.items.length} {key === "viaturas" ? "viatura(s)" : "policial(is)"}</span>
                    </div>
                  </TableCell>
                </TableRow>
                {section.items.map(renderItemRow)}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function PoliceOrganizer() {
  const qc = useQueryClient();
  const { activeCityId } = useActiveCity();
  const police = useRegistry("policiais");
  const guarnicoes = useRegistry("guarnicoes");
  const change = useMutation({
    mutationFn: ({ item, guarnicaoId }: { item: Item; guarnicaoId: string }) =>
      apiPut<Item>(`/policiais/${item.id}`, {
        nome: item.nome ?? "",
        patente: item.patente ?? "",
        id_rp: item.id_rp ?? "",
        guarnicao_id: guarnicaoId,
        cidade_id: activeCityId,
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
      {!activeCityId ? <p className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-4 text-sm text-amber-200">Selecione uma cidade no topo para organizar os policiais dela.</p> : police.isLoading || guarnicoes.isLoading ? (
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
  const [activeTab, setActiveTab] = useState<CadastroTabKey>("guarnicoes");
  const groups = useQuery({ queryKey: ["codigo-penal-grupos"], queryFn: () => apiGet<CodigoPenalGrupo[]>("/codigo-penal/grupos") });
  const cities = groups.data ?? [];

  const activeGroup = REGISTRY_GROUPS.find((group) => group.items.some((item) => item.key === activeTab)) ?? REGISTRY_GROUPS[0];
  const activeRegistry = activeTab === "organizar" ? null : REGISTRIES[activeTab];
  const activeScope = activeTab === "organizar" ? "city" : activeRegistry?.scope;

  return (
    <div className="space-y-6">
      <div className="site-page-banner">
        <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Registros táticos</p>
        <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1">Cadastros</h1>
        <p className="text-slate-400 mt-2">Escolha uma categoria e depois o cadastro que deseja administrar. A cidade ativa é selecionada no cabeçalho.</p>
      </div>

      {groups.isError && <p className="rounded-lg border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">Não foi possível carregar as cidades. Verifique a conexão e tente novamente.</p>}
      {!groups.isLoading && cities.length === 0 && <p className="rounded-lg border border-amber-500/30 bg-amber-950/10 p-3 text-sm text-amber-200">Nenhuma cidade cadastrada. Crie um grupo na aba Settings → Código Penal antes de adicionar cadastros por cidade.</p>}

      <section className="space-y-3" aria-label="Categorias de cadastros">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Categorias</h2>
          <span className="text-xs text-slate-500">{REGISTRY_GROUPS.length} grupos</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {REGISTRY_GROUPS.map((group) => {
            const Icon = group.icon;
            const selected = activeGroup.key === group.key;
            return (
              <button
                key={group.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveTab(group.items[0].key)}
                className={`min-w-0 rounded-xl border p-3 text-left transition-all ${selected ? "border-amber-400/60 bg-amber-500/10 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.12)]" : "border-slate-800 bg-slate-900/55 hover:border-slate-600 hover:bg-slate-900"}`}
                data-testid={`cadastro-group-${group.key}`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-amber-400/15 text-amber-300" : "bg-slate-800 text-slate-400"}`}>
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-semibold ${selected ? "text-amber-200" : "text-slate-200"}`}>{group.title}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-500">{group.items.length} cadastros</span>
                  </span>
                </div>
                <span className="mt-2.5 hidden text-xs leading-relaxed text-slate-500 sm:block">{group.description}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/35" aria-label="Cadastros da categoria selecionada">
        <div className="border-b border-slate-800 px-3 pt-3 sm:px-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-heading text-base font-bold text-slate-100">{activeGroup.title}</h2>
              <p className="text-xs text-slate-500">{activeGroup.description}</p>
            </div>
            {activeScope && (
              <span className={`w-fit rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${activeScope === "city" ? "border-sky-500/25 bg-sky-500/10 text-sky-300" : "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"}`}>
                {activeScope === "city" ? "Exclusivo da cidade" : "Compartilhado entre cidades"}
              </span>
            )}
          </div>
          <nav className="mt-3 flex gap-1.5 overflow-x-auto pb-3" role="tablist" aria-label="Selecionar cadastro">
            {activeGroup.items.map((item) => {
              const selected = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  id={`cadastro-tab-${item.key}`}
                  role="tab"
                  aria-selected={selected}
                  aria-controls="cadastro-panel"
                  onClick={() => setActiveTab(item.key)}
                  className={`shrink-0 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${selected ? "border-amber-400/40 bg-amber-400/10 text-amber-200" : "border-transparent text-slate-400 hover:border-slate-700 hover:bg-slate-800/70 hover:text-slate-200"}`}
                  data-testid={`tab-${item.key}`}
                >
                  {item.title}
                </button>
              );
            })}
          </nav>
        </div>

        <div id="cadastro-panel" role="tabpanel" aria-labelledby={`cadastro-tab-${activeTab}`} className="p-3 sm:p-4" data-testid="cadastro-panel">
          {activeTab === "organizar" ? <PoliceOrganizer /> : activeRegistry ? <RegistryPanel config={activeRegistry} /> : null}
        </div>
      </section>
    </div>
  );
}
