import { Link, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity, ArrowUpRight, CalendarDays, ClipboardList, FileText, History,
  ShieldCheck, TrendingUp, Users, UserRound, type LucideIcon,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useActiveCity } from "@/lib/city";
import type { CodigoPenalGrupo } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface DailyTotal {
  data: string;
  total: number;
}

interface UserTotal {
  id: string;
  nome: string;
  total: number;
}

interface OccurrenceTotal {
  tipo: string;
  total: number;
}

interface BoletimResumo {
  id: string;
  titulo: string;
  cidade_id: string;
  cidade_nome: string;
  autor_nome: string;
  autor_username: string;
  tipo_ocorrencia?: string;
  created_at: string;
  ultima_origem?: "copiado" | "baixado";
}

interface DashboardSummary {
  total: number;
  hoje: number;
  ultimos_7_dias: number;
  mes: number;
  serie_7_dias: DailyTotal[];
  principais_usuarios: UserTotal[];
  principais_ocorrencias: OccurrenceTotal[];
  recentes: BoletimResumo[];
  cidade_id: string;
  atualizado_em: string;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

function formatDate(value: string, options: Intl.DateTimeFormatOptions = {}) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("pt-BR", { dateStyle: "short", ...options });
}

function shortDay(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return date.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
}

function StatCard({
  label, value, detail, icon: Icon, tone,
}: {
  label: string;
  value: number;
  detail: string;
  icon: LucideIcon;
  tone: "blue" | "gold" | "green" | "slate";
}) {
  return (
    <article className={`dashboard-stat dashboard-stat-${tone}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="dashboard-stat-label">{label}</p>
          <p className="dashboard-stat-value">{formatNumber(value)}</p>
        </div>
        <span className="dashboard-stat-icon"><Icon className="size-5" /></span>
      </div>
      <p className="dashboard-stat-detail">{detail}</p>
    </article>
  );
}

export default function Dashboard() {
  const me = useMe();
  const { activeCityId } = useActiveCity();
  const [cityFilter, setCityFilter] = useState(activeCityId);
  useEffect(() => setCityFilter(activeCityId), [activeCityId]);
  const cities = useQuery({
    queryKey: ["codigo-penal-grupos"],
    queryFn: () => apiGet<CodigoPenalGrupo[]>("/codigo-penal/grupos"),
  });
  const activeCity = cities.data?.find((city) => city.id === cityFilter);
  const selectedCityName = cityFilter
    ? activeCity?.nome ?? (cities.isLoading ? "Carregando cidade…" : "Cidade não encontrada")
    : "Todas as cidades";
  const summary = useQuery({
    queryKey: ["dashboard-resumo", cityFilter],
    queryFn: () => apiGet<DashboardSummary>(`/dashboard/resumo${cityFilter ? `?cidade_id=${encodeURIComponent(cityFilter)}` : ""}`),
    enabled: Boolean(me.data && me.data.role === "admin"),
    refetchInterval: 60_000,
  });

  if (me.data && me.data.role !== "admin") return <Navigate to="/" replace />;
  const data = summary.data;
  const maxDaily = Math.max(1, ...(data?.serie_7_dias ?? []).map((item) => item.total));

  return (
    <div className="space-y-6">
      <section className="page-hero page-hero-with-image dashboard-hero animate-rise">
        <div className="page-hero-main">
          <div className="page-hero-eyebrow"><span className="page-hero-dot" /> VISÃO ADMINISTRATIVA <span className="page-hero-eyebrow-divider">/</span> BO POLÍCIA</div>
          <h1 className="page-hero-title">Painel <span>de controle</span></h1>
          <p className="page-hero-description">
            Acompanhe os boletins registrados, a atividade da equipe e os últimos documentos emitidos.
          </p>
          <div className="dashboard-hero-actions">
            <Button render={<Link to="/historico" />} className="gap-2"><History className="size-4" /> Consultar histórico</Button>
            <Button render={<Link to="/logs" />} variant="outline" className="gap-2 border-slate-600 bg-slate-950/30"><Activity className="size-4" /> Auditoria do sistema</Button>
          </div>
        </div>
        <div className="page-hero-meta dashboard-hero-meta">
          <div className="page-hero-meta-item"><span className="page-hero-meta-icon"><ShieldCheck className="size-4" /></span><span><strong>Acesso administrativo</strong><small>Indicadores protegidos</small></span></div>
          <div className="page-hero-meta-item"><span className="page-hero-meta-icon page-hero-meta-icon-gold"><CalendarDays className="size-4" /></span><span><strong>{selectedCityName}</strong><small>Filtro de cidade ativo</small></span></div>
          <div className="page-hero-meta-item"><span className="page-hero-meta-icon page-hero-meta-icon-green"><Activity className="size-4" /></span><span><strong>Atualização automática</strong><small>A cada 60 segundos</small></span></div>
        </div>
      </section>

      {summary.isError && (
        <div className="dashboard-error" role="alert">
          Não foi possível carregar os indicadores. Verifique sua conexão e atualize a página.
        </div>
      )}

      <section className="dashboard-scope-filter">
        <div><span>ESCOPO DOS INDICADORES</span><strong>{selectedCityName}</strong></div>
        <Select value={cityFilter || "todas"} onValueChange={(value) => setCityFilter(value === "todas" ? "" : value)}>
          <SelectTrigger className="w-full sm:w-[240px]" aria-label="Filtrar painel por cidade"><SelectValue placeholder="Todas as cidades">{(value) => value === "todas" ? "Todas as cidades" : cities.data?.find((city) => city.id === value)?.nome ?? (cities.isLoading ? "Carregando…" : "Cidade não encontrada")}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as cidades</SelectItem>
            {(cities.data ?? []).map((city) => <SelectItem key={city.id} value={city.id}>{city.nome}</SelectItem>)}
          </SelectContent>
        </Select>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Indicadores de boletins">
        <StatCard label="Boletins registrados" value={data?.total ?? 0} detail="Total consolidado no sistema" icon={FileText} tone="blue" />
        <StatCard label="Hoje" value={data?.hoje ?? 0} detail="Novos boletins no dia atual" icon={Activity} tone="gold" />
        <StatCard label="Últimos 7 dias" value={data?.ultimos_7_dias ?? 0} detail="Produção na última semana" icon={TrendingUp} tone="green" />
        <StatCard label="Neste mês" value={data?.mes ?? 0} detail="Desde o primeiro dia do mês" icon={ClipboardList} tone="slate" />
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,.85fr)] gap-5">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <p className="dashboard-kicker">MOVIMENTAÇÃO</p>
              <h2>Boletins por dia</h2>
              <p>Quantidade de boletins únicos registrados nos últimos sete dias.</p>
            </div>
            <span className="dashboard-panel-icon"><TrendingUp className="size-5" /></span>
          </div>
          {summary.isLoading ? (
            <div className="dashboard-chart-empty">Carregando movimentação…</div>
          ) : (
            <div className="dashboard-chart" role="img" aria-label="Gráfico de barras com o total de boletins por dia nos últimos sete dias">
              {(data?.serie_7_dias ?? []).map((item) => (
                <div className="dashboard-chart-column" key={item.data}>
                  <span className="dashboard-chart-value">{item.total}</span>
                  <div className="dashboard-chart-track">
                    <div className="dashboard-chart-bar" style={{ height: `${item.total === 0 ? 2 : Math.max(8, (item.total / maxDaily) * 100)}%` }} />
                  </div>
                  <span className="dashboard-chart-day">{shortDay(item.data)}</span>
                  <span className="dashboard-chart-date">{item.data.slice(8, 10)}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <p className="dashboard-kicker">EQUIPE</p>
              <h2>Atividade no mês</h2>
              <p>Usuários com mais boletins registrados.</p>
            </div>
            <span className="dashboard-panel-icon"><Users className="size-5" /></span>
          </div>
          <div className="dashboard-users-list">
            {summary.isLoading && <p className="dashboard-chart-empty">Carregando equipe…</p>}
            {!summary.isLoading && (data?.principais_usuarios ?? []).length === 0 && (
              <p className="dashboard-chart-empty">Ainda não há registros neste período.</p>
            )}
            {(data?.principais_usuarios ?? []).map((user, index) => {
              const top = Math.max(1, ...(data?.principais_usuarios ?? []).map((item) => item.total));
              return (
                <div className="dashboard-user-row" key={user.id || user.nome}>
                  <span className="dashboard-user-rank">{index + 1}</span>
                  <span className="dashboard-user-avatar"><UserRound className="size-4" /></span>
                  <div className="dashboard-user-info">
                    <strong>{user.nome}</strong>
                    <span><i style={{ width: `${Math.max(5, (user.total / top) * 100)}%` }} /></span>
                  </div>
                  <b>{formatNumber(user.total)}</b>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="dashboard-panel">
        <div className="dashboard-panel-heading">
          <div>
            <p className="dashboard-kicker">CLASSIFICAÇÃO</p>
            <h2>Tipos de ocorrência mais registrados</h2>
            <p>Top cinco no mês atual, com base no tipo selecionado no formulário do B.O.</p>
          </div>
          <span className="dashboard-panel-icon"><ClipboardList className="size-5" /></span>
        </div>
        {(data?.principais_ocorrencias ?? []).length === 0 ? (
          <div className="dashboard-chart-empty">Ainda não há tipos classificados neste período. Os novos registros passarão a alimentar este indicador.</div>
        ) : (
          <div className="dashboard-types-list">
            {(data?.principais_ocorrencias ?? []).map((item, index) => {
              const top = Math.max(1, ...(data?.principais_ocorrencias ?? []).map((entry) => entry.total));
              return (
                <div className="dashboard-type-row" key={item.tipo}>
                  <span className="dashboard-user-rank">{index + 1}</span>
                  <div className="dashboard-type-main">
                    <strong>{item.tipo}</strong>
                    <span><i style={{ width: `${Math.max(5, (item.total / top) * 100)}%` }} /></span>
                  </div>
                  <b>{formatNumber(item.total)}</b>
                </div>
              );
            })}
          </div>
        )}
        <p className="dashboard-footnote mt-4">Os boletins antigos não continham uma classificação estruturada e não são classificados automaticamente.</p>
      </section>

      <section className="dashboard-panel">
        <div className="dashboard-panel-heading dashboard-recent-heading">
          <div>
            <p className="dashboard-kicker">REGISTROS RECENTES</p>
            <h2>Últimos boletins</h2>
            <p>Um boletim aparece uma única vez, mesmo que tenha sido copiado e baixado.</p>
          </div>
          <Button render={<Link to="/historico" />} variant="outline" className="gap-2 border-slate-700 bg-slate-950/30">
            Ver histórico completo <ArrowUpRight className="size-4" />
          </Button>
        </div>
        {summary.isLoading ? (
          <div className="dashboard-chart-empty">Carregando registros recentes…</div>
        ) : (data?.recentes ?? []).length === 0 ? (
          <div className="dashboard-empty-state"><FileText className="size-8" /><strong>Nenhum boletim registrado</strong><span>Os documentos aparecerão aqui depois de serem copiados ou baixados.</span></div>
        ) : (
          <div className="dashboard-recent-list">
            {(data?.recentes ?? []).map((bo) => (
              <Link className="dashboard-recent-row" to={`/historico?abrir=${encodeURIComponent(bo.id)}`} key={bo.id}>
                <span className="dashboard-recent-file"><FileText className="size-4" /></span>
                <span className="dashboard-recent-main"><strong>{bo.titulo}</strong><small>{bo.autor_nome} · {bo.cidade_nome || "Cidade não identificada"}{bo.tipo_ocorrencia ? ` · ${bo.tipo_ocorrencia}` : ""}</small></span>
                <span className="dashboard-recent-date">{formatDate(bo.created_at, { timeStyle: "short" })}</span>
                <ArrowUpRight className="dashboard-recent-arrow size-4" />
              </Link>
            ))}
          </div>
        )}
      </section>
      <p className="dashboard-footnote">
        {data?.atualizado_em ? `Dados atualizados em ${formatDate(data.atualizado_em, { timeStyle: "medium" })}.` : ""}
        {" "}Os indicadores consolidam cópias e downloads do mesmo texto em um único boletim.
      </p>
    </div>
  );
}
