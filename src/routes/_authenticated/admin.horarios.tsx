import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { saveBusinessHours } from "@/lib/admin.functions";
import { getPublicCatalog } from "@/lib/booking.functions";
import { WEEKDAY_LABELS } from "@/lib/barbershop-config";
import { PageHeader } from "./admin.agendamentos";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/horarios")({ component: Page });

type Row = { weekday: number; start_time: string; end_time: string; is_closed: boolean };

function Page() {
  const qc = useQueryClient();
  const catalog = useServerFn(getPublicCatalog);
  const saveFn = useServerFn(saveBusinessHours);
  const { data } = useQuery({ queryKey: ["catalog"], queryFn: () => catalog({}) });
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    if (!data?.hours) return;
    const map = new Map(data.hours.map((h: any) => [h.weekday, h]));
    const next: Row[] = Array.from({ length: 7 }, (_, i) => {
      const h = map.get(i);
      return {
        weekday: i,
        start_time: h?.start_time?.slice(0, 5) ?? "10:00",
        end_time: h?.end_time?.slice(0, 5) ?? "19:00",
        is_closed: h?.is_closed ?? (i === 1),
      };
    });
    setRows(next);
  }, [data]);

  const saveMut = useMutation({
    mutationFn: () => saveFn({ data: { hours: rows } }),
    onSuccess: () => { toast.success("Horários salvos"); qc.invalidateQueries({ queryKey: ["catalog"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  function update(i: number, patch: Partial<Row>) {
    setRows(rows.map((r) => r.weekday === i ? { ...r, ...patch } : r));
  }

  return (
    <div>
      <PageHeader title="Horários de funcionamento" description="Defina os horários gerais da barbearia por dia da semana."
        actions={<button onClick={() => saveMut.mutate()} disabled={saveMut.isPending} className="btn-primary !py-2 text-sm disabled:opacity-50">{saveMut.isPending ? "Salvando..." : "Salvar alterações"}</button>} />

      <div className="mt-6 surface-card divide-y divide-border/60">
        {rows.map((r) => (
          <div key={r.weekday} className="flex flex-wrap items-center gap-4 p-4">
            <div className="w-28 shrink-0 font-semibold">{WEEKDAY_LABELS[r.weekday]}</div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!r.is_closed} onChange={(e) => update(r.weekday, { is_closed: !e.target.checked })} />
              Aberto
            </label>
            <div className={"flex items-center gap-2 text-sm " + (r.is_closed ? "opacity-40" : "")}>
              <input type="time" className="field !py-1.5 !px-2" disabled={r.is_closed} value={r.start_time} onChange={(e) => update(r.weekday, { start_time: e.target.value })} />
              <span className="text-muted-foreground">até</span>
              <input type="time" className="field !py-1.5 !px-2" disabled={r.is_closed} value={r.end_time} onChange={(e) => update(r.weekday, { end_time: e.target.value })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
