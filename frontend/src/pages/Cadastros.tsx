import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface FieldDef { key: string; label: string; placeholder?: string; required?: boolean }
interface RegistryConfig { path: string; singular: string; fields: FieldDef[] }

const CONFIGS: Record<string, RegistryConfig> = {
  viaturas: {
    path: "viaturas",
    singular: "viatura",
    fields: [
      { key: "prefixo", label: "Prefixo", placeholder: "CHQ-3021", required: true },
      { key: "modelo", label: "Modelo", placeholder: "Trailblazer" },
      { key: "placa", label: "Placa", placeholder: "PM3021" },
    ],
  },
  policiais: {
    path: "policiais",
    singular: "policial",
    fields: [
      { key: "nome", label: "Nome de guerra", placeholder: "Silva", required: true },
      { key: "patente", label: "Patente", placeholder: "Sd PM" },
      { key: "id_rp", label: "ID", placeholder: "1234" },
    ],
  },
  suspeitos: {
    path: "suspeitos",
    singular: "suspeito",
    fields: [
      { key: "nome", label: "Nome", placeholder: "João da Silva", required: true },
      { key: "rg", label: "RG / ID", placeholder: "5521" },
      { key: "veiculo_modelo", label: "Veículo", placeholder: "Sultan" },
      { key: "veiculo_cor", label: "Cor", placeholder: "Preto" },
      { key: "veiculo_placa", label: "Placa", placeholder: "ABC1234" },
    ],
  },
};

type Item = Record<string, string> & { id: string };

const blank = (c: RegistryConfig) => Object.fromEntries(c.fields.map((f) => [f.key, ""]));

function RegistryPanel({ config }: { config: RegistryConfig }) {
  const qc = useQueryClient();
  const { path, singular, fields } = config;
  const [values, setValues] = useState<Record<string, string>>(() => blank(config));
  const [editId, setEditId] = useState<string | null>(null);
  const list = useQuery({ queryKey: [path], queryFn: () => apiGet<Item[]>(`/${path}`) });

  const reset = () => { setValues(blank(config)); setEditId(null); };
  const save = useMutation({
    mutationFn: () => (editId ? apiPut<Item>(`/${path}/${editId}`, values) : apiPost<Item>(`/${path}`, values)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [path] });
      toast.success(editId ? `${singular} atualizado(a)` : `${singular} cadastrado(a)`);
      reset();
    },
    onError: () => toast.error("Erro ao salvar. Verifique os campos obrigatórios."),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete(`/${path}/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: [path] }); toast(`${singular} removido(a)`); },
  });

  const required = fields.filter((f) => f.required).every((f) => values[f.key]?.trim());

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        className="lg:col-span-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4"
        onSubmit={(e) => { e.preventDefault(); if (required) save.mutate(); }}
        data-testid={`${path}-form`}
      >
        <h3 className="font-heading font-black uppercase tracking-tight text-lg">
          {editId ? `Editar ${singular}` : `Novo(a) ${singular}`}
        </h3>
        {fields.map((f) => (
          <div key={f.key}>
            <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">
              {f.label}{f.required && <span className="text-amber-400"> *</span>}
            </Label>
            <Input
              data-testid={`${path}-${f.key}-input`}
              placeholder={f.placeholder}
              value={values[f.key] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
          </div>
        ))}
        <div className="flex gap-2">
          <Button type="submit" disabled={!required || save.isPending} data-testid={`${path}-save-button`}>
            {editId ? <Save className="size-4" /> : <Plus className="size-4" />}
            {editId ? "Salvar" : "Cadastrar"}
          </Button>
          {editId && (
            <Button type="button" variant="ghost" onClick={reset} data-testid={`${path}-cancel-button`}>
              <X className="size-4" /> Cancelar
            </Button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-slate-900/60 p-2">
        <Table data-testid={`${path}-table`}>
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
              <TableRow><TableCell colSpan={fields.length + 1} className="text-slate-500" data-testid={`${path}-empty`}>Nenhum registro ainda.</TableCell></TableRow>
            )}
            {!list.isError && (list.data ?? []).map((it) => (
              <TableRow key={it.id} data-testid={`${path}-row-${it.id}`}>
                {fields.map((f) => <TableCell key={f.key}>{it[f.key] || <span className="text-slate-600">—</span>}</TableCell>)}
                <TableCell className="text-right whitespace-nowrap">
                  <Button
                    size="icon-sm" variant="ghost" aria-label="Editar" data-testid={`${path}-edit-${it.id}`}
                    onClick={() => { setEditId(it.id); setValues(Object.fromEntries(fields.map((f) => [f.key, it[f.key] ?? ""]))); }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    size="icon-sm" variant="ghost" aria-label="Excluir" data-testid={`${path}-delete-${it.id}`}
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

export default function Cadastros() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-amber-400 font-semibold">Registros táticos</p>
        <h1 className="font-heading font-black uppercase tracking-tight text-4xl md:text-5xl mt-1">Cadastros</h1>
        <p className="text-slate-400 mt-2">Cadastre viaturas, policiais e suspeitos para preencher o B.O mais rápido.</p>
      </div>
      <Tabs defaultValue="viaturas">
        <TabsList>
          <TabsTrigger value="viaturas" data-testid="tab-viaturas">Viaturas</TabsTrigger>
          <TabsTrigger value="policiais" data-testid="tab-policiais">Policiais</TabsTrigger>
          <TabsTrigger value="suspeitos" data-testid="tab-suspeitos">Suspeitos</TabsTrigger>
        </TabsList>
        {Object.entries(CONFIGS).map(([k, c]) => (
          <TabsContent key={k} value={k} className="pt-4">
            <RegistryPanel config={c} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
