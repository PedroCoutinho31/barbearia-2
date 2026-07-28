import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAppointments, cancelAppointment, deleteAppointment } from "@/lib/admin.functions";
import { brlCents, formatDateBR, todayISO } from "@/lib/format";
import { X, Trash2, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/agendamentos")({
  component: Page,
});

type SortKey = "datetime" | "barber";
type SortDir = "asc" | "desc";

function Page() {
  const list = useServerFn(listAppointments);
  const cancelFn = useServerFn(cancelAppointment);
  const deleteFn = useServerFn(deleteAppointment);
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"proximos" | "hoje" | "todos">("proximos");
  const [barberFilter, setBarberFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("datetime");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const { data: appointments = [], isLoading } = useQuery({
    queryKey: ["admin", "appointments"],
    queryFn: () => list({}),
  });

  const today = todayISO();

  const barbers = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of appointments as any[]) {
      if (a.barber?.id) map.set(a.barber.id, a.barber.name);
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [appointments]);

  const list2 = useMemo(() => {
    const filtered = (appointments as any[]).filter((a) => {
      if (filter === "hoje" && a.appt_date !== today) return false;
      if (filter === "proximos" && a.appt_date < today) return false;
      if (barberFilter !== "all" && a.barber?.id !== barberFilter) return false;
      return true;
    });
    const dirMul = sortDir === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      if (sortKey === "barber") {
        const cmp = (a.barber?.name ?? "").localeCompare(b.barber?.name ?? "");
        if (cmp !== 0) return cmp * dirMul;
        // tiebreaker: datetime asc
        return (a.appt_date + a.start_time).localeCompare(b.appt_date + b.start_time);
      }
      return (a.appt_date + a.start_time).localeCompare(b.appt_date + b.start_time) * dirMul;
    });
    return filtered;
  }, [appointments, filter, barberFilter, sortKey, sortDir, today]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }
  function SortIcon({ k }: { k: SortKey }) {
    if (sortKey !== k) return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-50" />;
    return sortDir === "asc"
      ? <ArrowUp className="ml-1 inline h-3 w-3" />
      : <ArrowDown className="ml-1 inline h-3 w-3" />;
  }

  const totalHoje = appointments
    .filter((a: any) => a.appt_date === today && a.status === "confirmado")
    .reduce((s: number, a: any) => s + (a.service?.price_cents ?? 0), 0);

  const cancelMut = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { id } }),
    onSuccess: () => { toast.success("Agendamento cancelado"); qc.invalidateQueries({ queryKey: ["admin", "appointments"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => { toast.success("Agendamento excluído"); qc.invalidateQueries({ queryKey: ["admin", "appointments"] }); setConfirmDelete(null); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Agendamentos" description="Todos os agendamentos da barbearia." />

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Hoje" value={String(appointments.filter((a: any) => a.appt_date === today).length)} />
        <Stat label="Próximos" value={String(appointments.filter((a: any) => a.appt_date >= today).length)} />
        <Stat label="Receita hoje" value={brlCents(totalHoje)} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
        {(["proximos", "hoje", "todos"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={"rounded-full border px-3 py-1.5 font-semibold capitalize transition " + (filter === f ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            {f}
          </button>
        ))}
        <div className="ml-auto">
          <label className="sr-only" htmlFor="barber-filter">Filtrar por barbeiro</label>
          <select
            id="barber-filter"
            value={barberFilter}
            onChange={(e) => setBarberFilter(e.target.value)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">Todos os barbeiros</option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 surface-card overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Carregando...</div>
        ) : list2.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Nenhum agendamento.</div>
        ) : (
          <>
            {/* Mobile: cards empilhados */}
            <ul className="divide-y divide-border/40 sm:hidden">
              {list2.map((a: any) => (
                <li key={a.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-medium">{a.client_name}</p>
                        {a.status === "confirmado" ? (
                          <span className="shrink-0 rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary-glow">Confirmado</span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-destructive/20 px-2 py-0.5 text-[10px] font-semibold text-destructive">Cancelado</span>
                        )}
                      </div>
                      {a.client_phone && <p className="mt-0.5 text-xs text-muted-foreground">{a.client_phone}</p>}
                      <p className="mt-2 text-sm">{a.service?.name} <span className="text-muted-foreground">· {brlCents(a.service?.price_cents ?? 0)}</span></p>
                      <p className="text-xs text-muted-foreground">com {a.barber?.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{formatDateBR(a.appt_date)} · {a.start_time.slice(0,5)} — {a.end_time.slice(0,5)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      {a.status === "confirmado" && (
                        <button aria-label="Cancelar" onClick={() => cancelMut.mutate(a.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive">
                          <X className="h-4 w-4" />
                        </button>
                      )}
                      <button aria-label="Excluir" onClick={() => setConfirmDelete(a.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop: tabela */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60 text-left text-xs uppercase text-muted-foreground">
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Serviço</th>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort("barber")} className="inline-flex items-center font-semibold uppercase hover:text-foreground">
                        Barbeiro<SortIcon k="barber" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort("datetime")} className="inline-flex items-center font-semibold uppercase hover:text-foreground">
                        Data / Hora<SortIcon k="datetime" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {list2.map((a: any) => (
                    <tr key={a.id} className="border-b border-border/40 last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-medium">{a.client_name}</p>
                        {a.client_phone && <p className="text-xs text-muted-foreground">{a.client_phone}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <p>{a.service?.name}</p>
                        <p className="text-xs text-muted-foreground">{brlCents(a.service?.price_cents ?? 0)}</p>
                      </td>
                      <td className="px-4 py-3">{a.barber?.name}</td>
                      <td className="px-4 py-3">
                        <p>{formatDateBR(a.appt_date)}</p>
                        <p className="text-xs text-muted-foreground">{a.start_time.slice(0,5)} — {a.end_time.slice(0,5)}</p>
                      </td>
                      <td className="px-4 py-3">
                        {a.status === "confirmado" ? (
                          <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary-glow">Confirmado</span>
                        ) : (
                          <span className="rounded-full bg-destructive/20 px-2 py-0.5 text-[10px] font-semibold text-destructive">Cancelado</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          {a.status === "confirmado" && (
                            <button aria-label="Cancelar" onClick={() => cancelMut.mutate(a.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive">
                              <X className="h-4 w-4" />
                            </button>
                          )}
                          <button aria-label="Excluir" onClick={() => setConfirmDelete(a.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Excluir agendamento?"
          message="Esta ação não pode ser desfeita."
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => deleteMut.mutate(confirmDelete)}
        />
      )}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (<div className="surface-card px-4 py-4"><p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>);
}
export function ConfirmDialog({ title, message, onCancel, onConfirm }: { title: string; message: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onCancel}>
      <div className="surface-card w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="btn-outline !py-2 text-sm">Cancelar</button>
          <button onClick={onConfirm} className="rounded-full bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground hover:brightness-110">Excluir</button>
        </div>
      </div>
    </div>
  );
}
