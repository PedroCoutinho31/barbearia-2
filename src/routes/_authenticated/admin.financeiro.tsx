import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getFinanceReport, getSaleFormOptions } from "@/lib/finance.functions";
import { brlCents } from "@/lib/format";
import { PageHeader } from "./admin.agendamentos";

export const Route = createFileRoute("/_authenticated/admin/financeiro")({ component: Page });

type Period = "hoje" | "semana" | "mes" | "ano";

function rangeFor(period: Period): { startISO: string; endISO: string; label: string } {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  if (period === "hoje") {
    end.setDate(end.getDate() + 1);
  } else if (period === "semana") {
    // Semana começa na segunda-feira (pt-BR): weekday 1
    const day = start.getDay(); // 0=dom,1=seg,...
    const diff = (day + 6) % 7; // dias desde segunda
    start.setDate(start.getDate() - diff);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 7);
  } else if (period === "mes") {
    start.setDate(1);
    end.setTime(start.getTime());
    end.setMonth(end.getMonth() + 1);
  } else {
    start.setMonth(0, 1);
    end.setTime(start.getTime());
    end.setFullYear(end.getFullYear() + 1);
  }
  const label = { hoje: "Hoje", semana: "Esta semana", mes: "Este mês", ano: "Este ano" }[period];
  return { startISO: start.toISOString(), endISO: end.toISOString(), label };
}

function Page() {
  const reportFn = useServerFn(getFinanceReport);
  const optionsFn = useServerFn(getSaleFormOptions);
  const [period, setPeriod] = useState<Period>("mes");
  const [barberId, setBarberId] = useState<string>("all");

  const range = useMemo(() => rangeFor(period), [period]);
  const { data: options } = useQuery({ queryKey: ["finance", "options"], queryFn: () => optionsFn({}) });
  const { data: report, isLoading } = useQuery({
    queryKey: ["finance", "report", period, barberId],
    queryFn: () => reportFn({ data: { startISO: range.startISO, endISO: range.endISO, barberId: barberId === "all" ? null : barberId } }),
  });

  // Cards de resumo para os quatro períodos, respeitando o filtro de barbeiro
  const summaries = (["hoje", "semana", "mes", "ano"] as const).map((p) => {
    const r = rangeFor(p);
    return { period: p, ...r };
  });

  return (
    <div>
      <PageHeader title="Financeiro" description="Faturamento por período. Considera apenas agendamentos confirmados." />

      <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
        {(["hoje", "semana", "mes", "ano"] as const).map((p) => (
          <button key={p} onClick={() => setPeriod(p)}
            className={"rounded-full border px-3 py-1.5 font-semibold capitalize transition " + (period === p ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            {p === "hoje" ? "Hoje" : p === "semana" ? "Esta semana" : p === "mes" ? "Este mês" : "Este ano"}
          </button>
        ))}
        <div className="ml-auto">
          <select value={barberId} onChange={(e) => setBarberId(e.target.value)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none">
            <option value="all">Todos os barbeiros</option>
            {(options?.barbers ?? []).map((b: any) => (
              <option key={b.id} value={b.id}>{b.name}{!b.is_active ? " (inativo)" : ""}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Comparativo rápido entre os quatro períodos */}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {summaries.map((s) => (
          <MiniCard key={s.period} period={s.period} label={s.label} barberId={barberId} active={period === s.period} onClick={() => setPeriod(s.period)} />
        ))}
      </div>

      <h2 className="mt-8 text-lg font-semibold">{range.label}</h2>
      {isLoading || !report ? (
        <div className="surface-card mt-3 p-8 text-center text-sm text-muted-foreground">Carregando...</div>
      ) : (
        <>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <Stat label="Faturamento total" value={brlCents(report.total_revenue_cents)} highlight />
            <Stat label="Serviços" value={brlCents(report.services.revenue_cents)} sub={`${report.services.count} atendimento(s) · ticket médio ${brlCents(report.services.avg_ticket_cents)}`} />
            <Stat label="Produtos" value={brlCents(report.products.revenue_cents)} sub={`${report.products.count} unidade(s) · ticket médio ${brlCents(report.products.avg_ticket_cents)}`} />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Breakdown title="Serviços realizados" rows={report.services.breakdown} emptyLabel="Nenhum atendimento no período." />
            <Breakdown title="Produtos vendidos" rows={report.products.breakdown} emptyLabel="Nenhuma venda de produto no período." />
          </div>
        </>
      )}
    </div>
  );
}

function MiniCard({ period, label, barberId, active, onClick }: { period: Period; label: string; barberId: string; active: boolean; onClick: () => void }) {
  const reportFn = useServerFn(getFinanceReport);
  const range = useMemo(() => rangeFor(period), [period]);
  const { data } = useQuery({
    queryKey: ["finance", "mini", period, barberId],
    queryFn: () => reportFn({ data: { startISO: range.startISO, endISO: range.endISO, barberId: barberId === "all" ? null : barberId } }),
  });
  return (
    <button onClick={onClick}
      className={"surface-card text-left p-4 transition " + (active ? "ring-2 ring-primary" : "hover:border-primary/40")}>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold">{data ? brlCents(data.total_revenue_cents) : "—"}</p>
      {data && (
        <p className="mt-0.5 text-[11px] text-muted-foreground">{data.services.count} serviço(s) · {data.products.count} produto(s)</p>
      )}
    </button>
  );
}

function Stat({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <div className={"surface-card px-4 py-4 " + (highlight ? "ring-1 ring-primary/50" : "")}>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Breakdown({ title, rows, emptyLabel }: { title: string; rows: { name: string; count: number; total_cents: number }[]; emptyLabel: string }) {
  return (
    <div className="surface-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border/40">
          {rows.map((r) => (
            <li key={r.name} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 truncate">
                <span className="font-semibold">{r.count}x</span> {r.name}
              </span>
              <span className="shrink-0 tabular-nums">{brlCents(r.total_cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
