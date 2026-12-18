import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Save, X } from "lucide-react";
import { apiPost, apiPut } from "@/lib/api";
import { REGISTRIES, useRegistry, type Item, type RegKey, type RegistryConfig } from "@/lib/registries";
import { useActiveCity } from "@/lib/city";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const NONE = "__none__";

const blank = (c: RegistryConfig, initial?: Record<string, string>) => ({
  ...Object.fromEntries(c.fields.map((f) => [f.key, f.default ?? ""])),
  ...initial,
});

function HierarchySelect({ value, onChange, guarnicaoId, testid }: {
  value: string;
  onChange: (value: string) => void;
  guarnicaoId: string;
  testid: string;
}) {
  const hierarchy = useRegistry("hierarquia-policiais");
  const guarnicoes = useRegistry("guarnicoes");
  const corp = (guarnicoes.data ?? []).find((g) => g.id === guarnicaoId)?.corporacao;
  const items = (hierarchy.data ?? [])
    .filter((item) => !corp || item.corporacao === corp)
    .sort((a, b) => Number(a.ordem ?? 0) - Number(b.ordem ?? 0) || a.nome.localeCompare(b.nome));
  const groups = [...new Set(items.map((item) => `${item.corporacao}|${item.grupo || "Outros"}`))];
  const manual = "__manual_hierarchy__";
  const none = "__none_hierarchy__";
  const [isManual, setIsManual] = useState(false);
  const selectedExists = items.some((item) => item.nome === value);
  const selectedValue = isManual ? manual : value && !selectedExists ? value : (value || none);

  return (
    <div className="space-y-2">
      <Select
        value={selectedValue}
        onValueChange={(next: string) => {
          if (next === manual) { setIsManual(true); onChange(""); return; }
          setIsManual(false);
          onChange(next === none ? "" : next);
        }}
      >
        <SelectTrigger className="w-full" data-testid={testid}>
          <SelectValue>
            {(v) => v === none ? "Selecione uma classificação" : v === manual ? "Digitar outra classificação" : String(v)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-80">
          <SelectItem value={none}>— Sem classificação —</SelectItem>
          {groups.map((groupKey) => {
            const [groupCorp, groupName] = groupKey.split("|");
            return (
              <SelectGroup key={groupKey}>
                <SelectLabel className="text-amber-400 uppercase tracking-wider text-[10px]">
                  {groupCorp === "PM" ? "Polícia Militar" : groupCorp === "PC" ? "Polícia Civil" : "GCM"} · {groupName}
                </SelectLabel>
                {items.filter((item) => item.corporacao === groupCorp && (item.grupo || "Outros") === groupName).map((item) => (
                  <SelectItem key={item.id} value={item.nome}>{item.nome}</SelectItem>
                ))}
              </SelectGroup>
            );
          })}
          {value && !selectedExists && <SelectItem value={value}>Atual: {value}</SelectItem>}
          <SelectItem value={manual}>+ Digitar outra classificação</SelectItem>
        </SelectContent>
      </Select>
      {value && !selectedExists && (
        <p className="text-[11px] text-amber-300">Classificação atual não está na lista. Você pode mantê-la ou escolher outra.</p>
      )}
      {isManual && (
        <Input
          data-testid={`${testid}-custom-input`}
          placeholder="Digite a patente, classe ou cargo"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoFocus
        />
      )}
    </div>
  );
}

/* ---------- Formulário de cadastro (usado em /cadastros e no "+" rápido) ---------- */
export function RegistryForm({
  config, initial, editId, onSaved, onCancel, compact,
}: {
  config: RegistryConfig;
  initial?: Record<string, string>;
  editId?: string | null;
  onSaved?: (it: Item) => void;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const qc = useQueryClient();
  const { activeCityId } = useActiveCity();
  const [values, setValues] = useState<Record<string, string>>(() => blank(config, initial));
  const p = `${config.key}`;
  const required = config.fields.filter((f) => f.required).every((f) => values[f.key]?.trim());

  const save = useMutation({
    mutationFn: () => {
      const payload = config.scope === "city" ? { ...values, cidade_id: activeCityId } : values;
      if (config.scope === "city" && !activeCityId) throw new Error("Selecione uma cidade antes de cadastrar.");
      return editId ? apiPut<Item>(`/${p}/${editId}`, payload) : apiPost<Item>(`/${p}`, payload);
    },
    onSuccess: (it) => {
      qc.invalidateQueries({ queryKey: [config.key] });
      toast.success(editId ? `${config.singular} atualizado(a)` : `${config.singular} cadastrado(a)`);
      if (!editId) setValues(blank(config, initial));
      onSaved?.(it);
    },
    onError: () => toast.error("Erro ao salvar. Verifique os campos obrigatórios."),
  });

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (required) save.mutate(); }}
      data-testid={`${p}-form`}
    >
      {config.fields.map((f) => (
        <div key={f.key}>
          <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">
            {f.label}{f.required && <span className="text-amber-400"> *</span>}
          </Label>
          {f.ref ? (
            <RegistrySelect reg={f.ref} value={values[f.key] ?? ""} onChange={(v) => set(f.key, v)} allowNone testid={`${p}-${f.key}-select`} noAdd={compact} />
          ) : f.hierarchy ? (
            <HierarchySelect value={values[f.key] ?? ""} onChange={(v) => set(f.key, v)} guarnicaoId={values.guarnicao_id ?? ""} testid={`${p}-${f.key}-select`} />
          ) : f.options ? (
            <Select value={values[f.key] || f.options[0].value} onValueChange={(v: string) => set(f.key, v)}>
              <SelectTrigger className="w-full" data-testid={`${p}-${f.key}-select`}>
                <SelectValue>{(v) => f.options?.find((o) => o.value === v)?.label ?? String(v)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {f.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Input
              data-testid={`${p}-${f.key}-input`}
              placeholder={f.placeholder}
              value={values[f.key] ?? ""}
              onChange={(e) => set(f.key, e.target.value)}
            />
          )}
        </div>
      ))}
      <div className="flex gap-2">
        <Button type="submit" disabled={!required || save.isPending || (config.scope === "city" && !activeCityId)} data-testid={`${p}-save-button`}>
          {editId ? <Save className="size-4" /> : <Plus className="size-4" />}
          {editId ? "Salvar" : "Cadastrar"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} data-testid={`${p}-cancel-button`}>
            <X className="size-4" /> Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}

/* ---------- Select de cadastro + botão "+" para cadastrar na hora ---------- */
export function RegistrySelect({
  reg, value, onChange, filter, defaults, allowNone, placeholder = "Selecione", testid, noAdd, searchable,
}: {
  reg: RegKey;
  value: string;
  onChange: (id: string) => void;
  filter?: (it: Item) => boolean;
  defaults?: Record<string, string>;
  allowNone?: boolean;
  placeholder?: string;
  testid: string;
  noAdd?: boolean;
  searchable?: boolean;
}) {
  const config = REGISTRIES[reg];
  const list = useRegistry(reg);
  const groupList = useRegistry(config.groupBy?.reg ?? reg);
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const all = list.data ?? [];
  const items = (filter ? all.filter(filter) : all).slice();
  if (reg === "tipos-ocorrencia" || reg === "guarnicoes") items.sort((a, b) => a.nome.localeCompare(b.nome));
  const isSearchable = searchable ?? reg === "guarnicoes";
  const visibleItems = search.trim()
    ? items.filter((it) => `${config.label(it)} ${it.corporacao ?? ""}`.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")))
    : items;
  const sections = (its: Item[]) => {
    if (reg === "guarnicoes") {
      return ["PM", "PC", "GCM"].map((corp) => ({
        title: corp === "PM" ? "Polícia Militar" : corp === "PC" ? "Polícia Civil" : "Guarda Civil Municipal",
        items: its.filter((it) => it.corporacao === corp),
      })).filter((sec) => sec.items.length);
    }
    const gb = config.groupBy;
    if (!gb) return [{ title: "", items: its }];
    const groups = groupList.data ?? [];
    const ids = new Set(groups.map((g) => g.id));
    return [
      ...groups.map((g) => ({ title: g.nome, items: its.filter((it) => it[gb.key] === g.id) })),
      { title: gb.noneLabel, items: its.filter((it) => !ids.has(it[gb.key])) },
    ].filter((sec) => sec.items.length);
  };
  const labelOf = (id: string) => {
    const it = all.find((x) => x.id === id);
    return it ? config.label(it) : placeholder;
  };

  if (isSearchable) {
    return (
      <div className="flex gap-2">
        <Popover open={searchOpen} onOpenChange={setSearchOpen}>
          <PopoverTrigger render={<Button type="button" variant="outline" className="flex-1 min-w-0 justify-between font-normal" data-testid={testid} />}>
            <span className={value ? "truncate" : "truncate text-slate-500"}>{value ? labelOf(value) : placeholder}</span>
            <span aria-hidden="true" className="text-slate-500">⌄</span>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-2">
            <Input
              autoFocus
              aria-label="Buscar guarnição"
              placeholder="Buscar guarnição..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9"
            />
            <div className="max-h-72 overflow-y-auto pt-2">
              {(allowNone || !value) && (
                <Button type="button" variant="ghost" className="w-full justify-start" onClick={() => { onChange(""); setSearchOpen(false); setSearch(""); }}>
                  — {placeholder} —
                </Button>
              )}
              {sections(visibleItems).map((section) => (
                <div key={section.title || "unidades"} className="mt-2 first:mt-0">
                  {section.title && <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400">{section.title}</p>}
                  {section.items.map((item) => (
                    <Button
                      key={item.id}
                      type="button"
                      variant={item.id === value ? "secondary" : "ghost"}
                      className="w-full justify-start font-normal"
                      onClick={() => { onChange(item.id); setSearchOpen(false); setSearch(""); }}
                    >
                      {config.label(item)}
                    </Button>
                  ))}
                </div>
              ))}
              {visibleItems.length === 0 && <p className="px-2 py-3 text-sm text-slate-500">{search ? "Nenhuma guarnição encontrada" : "Nenhum cadastro"}</p>}
            </div>
          </PopoverContent>
        </Popover>
        {!noAdd && (
          <>
            <Button type="button" variant="outline" size="icon" aria-label={`Cadastrar ${config.singular}`} onClick={() => setOpen(true)} data-testid={`${testid}-add-button`}>
              <Plus className="size-4" />
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle className="font-heading uppercase tracking-tight">Cadastrar {config.singular}</DialogTitle></DialogHeader>
                {open && <RegistryForm config={config} initial={defaults} compact onSaved={(it) => { onChange(it.id); setOpen(false); }} />}
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <Select
        value={value || NONE}
        onValueChange={(v: string) => { onChange(v === NONE ? "" : v); setSearch(""); }}
      >
        <SelectTrigger className="w-full min-w-0" data-testid={testid}>
          <SelectValue>
            {(v) => <span className={v === NONE ? "text-slate-500" : "truncate"}>{v === NONE ? placeholder : labelOf(v as string)}</span>}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {isSearchable && (
            <div className="sticky top-0 z-10 bg-popover p-2" onKeyDown={(e) => e.stopPropagation()}>
              <Input
                autoFocus
                aria-label="Buscar guarnição"
                placeholder="Buscar guarnição..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                className="h-8"
              />
            </div>
          )}
          {(allowNone || !value) && <SelectItem value={NONE}>— {placeholder} —</SelectItem>}
          {sections(visibleItems).map((sec) => (
            <SelectGroup key={sec.title || "_"}>
              {sec.title && <SelectLabel className="text-amber-400 uppercase tracking-wider text-[10px]">{sec.title}</SelectLabel>}
              {sec.items.map((it) => (
                <SelectItem key={it.id} value={it.id} data-testid={`${testid}-option-${it.id}`}>{config.label(it)}</SelectItem>
              ))}
            </SelectGroup>
          ))}
          {visibleItems.length === 0 && <div className="px-2 py-1.5 text-sm text-slate-500">{search ? "Nenhuma guarnição encontrada" : "Nenhum cadastro"}</div>}
        </SelectContent>
      </Select>
      {!noAdd && (
        <>
          <Button
            type="button" variant="outline" size="icon" aria-label={`Cadastrar ${config.singular}`}
            onClick={() => setOpen(true)} data-testid={`${testid}-add-button`}
          >
            <Plus className="size-4" />
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="font-heading uppercase tracking-tight">Cadastrar {config.singular}</DialogTitle>
              </DialogHeader>
              {open && (
                <RegistryForm
                  config={config}
                  initial={defaults}
                  compact
                  onSaved={(it) => { onChange(it.id); setOpen(false); }}
                />
              )}
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

/* ---------- Mostra o rótulo de um item referenciado ---------- */
export function RefLabel({ reg, id }: { reg: RegKey; id: string }) {
  const list = useRegistry(reg);
  const it = (list.data ?? []).find((x) => x.id === id);
  return it ? <>{REGISTRIES[reg].label(it)}</> : <span className="text-slate-600">—</span>;
}
