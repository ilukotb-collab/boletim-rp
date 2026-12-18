import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import type { Artigo } from "@/lib/types";
import { brl, formatArt, totais } from "@/lib/bo";
import { cn } from "@/lib/utils";

interface Props {
  artigos: Artigo[];
  selected: string[];
  onToggle: (art: string) => void;
  loading: boolean;
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function PenalPicker({ artigos, selected, onToggle, loading }: Props) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return artigos;
    return artigos.filter((a) => norm(`${a.art} ${a.crime} ${a.detalhes}`).includes(n));
  }, [artigos, q]);
  const sel = artigos.filter((a) => selected.includes(a.art));
  const t = totais(sel);

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-blue-500/30 bg-blue-950/20 p-3" data-testid="penal-selected">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-blue-300">
            Selecionados ({sel.length})
          </p>
          {sel.length > 0 && (
            <button
              type="button"
              data-testid="penal-clear-all"
              onClick={() => sel.forEach((a) => onToggle(a.art))}
              className="text-xs text-slate-400 hover:text-red-300 transition-colors duration-150"
            >
              Remover todos
            </button>
          )}
        </div>
        {sel.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum artigo selecionado — marque na lista abaixo.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {sel.map((a) => (
              <span
                key={a.art}
                data-testid={`penal-chip-${a.art}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 border border-slate-700 pl-2 pr-1 py-1 text-xs animate-rise"
              >
                <span className="font-mono text-amber-400">{formatArt(a.art)}</span>
                <span className="font-medium">{a.crime}</span>
                <span className="text-slate-500">· {a.pena}m</span>
                <button
                  type="button"
                  aria-label={`Remover ${formatArt(a.art)}`}
                  data-testid={`penal-chip-remove-${a.art}`}
                  onClick={() => onToggle(a.art)}
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-red-900/60 hover:text-red-200 transition-colors duration-150"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-500" />
        <Input
          data-testid="penal-search-input"
          placeholder="Buscar por artigo ou crime (ex: 157, tráfico)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="max-h-72 overflow-y-auto rounded-md border border-slate-800 divide-y divide-slate-800/70 bg-slate-950/40" data-testid="penal-list">
        {loading && <p className="p-4 text-sm text-slate-500">Carregando código penal…</p>}
        {!loading && filtered.length === 0 && (
          <p className="p-4 text-sm text-slate-500" data-testid="penal-empty">Nenhum artigo encontrado.</p>
        )}
        {filtered.map((a) => {
          const checked = selected.includes(a.art);
          return (
            <label
              key={a.art}
              className={cn(
                "flex items-start gap-3 px-3 py-2.5 cursor-pointer transition-colors duration-150",
                checked ? "bg-blue-600/10" : "hover:bg-slate-800/40",
              )}
              data-testid={`penal-item-${a.art}`}
            >
              <Checkbox
                checked={checked}
                onCheckedChange={() => onToggle(a.art)}
                data-testid={`penal-checkbox-${a.art}`}
                className="mt-0.5"
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-amber-400">{formatArt(a.art)}</span>
                  <span className="text-sm font-medium">{a.crime}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-400">
                  <span>{a.pena} meses</span>
                  <span>{a.multa ? brl(a.multa) : "sem multa"}</span>
                  <span className={a.fianca ? "text-emerald-400" : "text-red-400"}>
                    {a.fianca ? "fiançável" : "inafiançável"}
                  </span>
                  {a.detalhes && <span className="text-slate-500 truncate">{a.detalhes}</span>}
                </div>
              </div>
            </label>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-2" data-testid="penal-totals">
        <div className="rounded-md bg-slate-950/60 border border-slate-800 p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">Pena total</p>
          <p className="font-heading text-xl font-bold" data-testid="penal-total-pena">{t.pena} meses</p>
        </div>
        <div className="rounded-md bg-slate-950/60 border border-slate-800 p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">Multa total</p>
          <p className="font-heading text-xl font-bold" data-testid="penal-total-multa">{brl(t.multa)}</p>
        </div>
        <div className="rounded-md bg-slate-950/60 border border-slate-800 p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">Fiança</p>
          {sel.length === 0 ? (
            <p className="font-heading text-xl font-bold text-slate-500" data-testid="penal-total-fianca">—</p>
          ) : (
            <Badge
              data-testid="penal-total-fianca"
              className={cn("mt-1 font-bold", t.fiancavel ? "bg-emerald-900 text-emerald-200" : "bg-red-900 text-red-100")}
            >
              {t.fiancavel ? "FIANÇÁVEL" : "INAFIANÇÁVEL"}
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
