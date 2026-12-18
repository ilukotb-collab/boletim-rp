import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Save, X } from "lucide-react";
import { apiPost, apiPut } from "@/lib/api";
import { REGISTRIES, useRegistry, type Item, type RegKey, type RegistryConfig } from "@/lib/registries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const NONE = "__none__";

const blank = (c: RegistryConfig, initial?: Record<string, string>) => ({
  ...Object.fromEntries(c.fields.map((f) => [f.key, f.default ?? ""])),
  ...initial,
});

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
  const [values, setValues] = useState<Record<string, string>>(() => blank(config, initial));
  const p = `${config.key}`;
  const required = config.fields.filter((f) => f.required).every((f) => values[f.key]?.trim());

  const save = useMutation({
    mutationFn: () => (editId ? apiPut<Item>(`/${p}/${editId}`, values) : apiPost<Item>(`/${p}`, values)),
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
        <Button type="submit" disabled={!required || save.isPending} data-testid={`${p}-save-button`}>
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
  const [search, setSearch] = useState("");
  const all = list.data ?? [];
  const items = (filter ? all.filter(filter) : all)
    .filter((it) => !search.trim() || config.label(it).toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")))
    .slice();
  if (reg === "tipos-ocorrencia") items.sort((a, b) => a.nome.localeCompare(b.nome));
  const sections = (its: Item[]) => {
    if (reg === "guarnicoes") {
      return [
        { title: "POLÍCIA MILITAR (PM)", items: its.filter((it) => it.corporacao === "PM") },
        { title: "POLÍCIA CIVIL (PC)", items: its.filter((it) => it.corporacao === "PC") },
        { title: "GUARDA CIVIL MUNICIPAL (GCM)", items: its.filter((it) => it.corporacao === "GCM") },
      ].filter((section) => section.items.length);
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

  return (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1 space-y-1">
      {searchable && <Input aria-label={`Buscar ${config.title}`} placeholder={`Buscar ${config.title.toLowerCase()}...`} value={search} onChange={(e) => setSearch(e.target.value)} className="h-8" />}
      <Select value={value || NONE} onValueChange={(v: string) => { onChange(v === NONE ? "" : v); setSearch(""); }}>
        <SelectTrigger className="w-full min-w-0" data-testid={testid}>
          <SelectValue>
            {(v) => <span className={v === NONE ? "text-slate-500" : "truncate"}>{v === NONE ? placeholder : labelOf(v as string)}</span>}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {(allowNone || !value) && <SelectItem value={NONE}>— {placeholder} —</SelectItem>}
          {sections(items).map((sec) => (
            <SelectGroup key={sec.title || "_"}>
              {sec.title && <SelectLabel className="text-amber-400 uppercase tracking-wider text-[10px]">{sec.title}</SelectLabel>}
              {sec.items.map((it) => (
                <SelectItem key={it.id} value={it.id} data-testid={`${testid}-option-${it.id}`}>{config.label(it)}</SelectItem>
              ))}
            </SelectGroup>
          ))}
          {items.length === 0 && <div className="px-2 py-1.5 text-sm text-slate-500">Nenhum cadastro</div>}
        </SelectContent>
      </Select>
      </div>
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
