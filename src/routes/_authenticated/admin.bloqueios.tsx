import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listBlocks, upsertBlock, deleteBlock } from "@/lib/admin.functions";
import { getPublicCatalog } from "@/lib/booking.functions";
import { WEEKDAY_SHORT } from "@/lib/barbershop-config";
import { PageHeader, ConfirmDialog } from "./admin.agendamentos";
import { formatDateBR } from "@/lib/format";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/bloqueios")({ component: Page });

const REASONS = [
  { value: "almoco", label: "Almoço" },
  { value: "folga", label: "Folga" },
  { value: "feriado", label: "Feriado" },
  { value: "evento", label: "Evento" },
  { value: "manutencao", label: "Manutenção" },
  { value: "pessoal", label: "Pessoal" },
  { value: "outro", label: "Outro" },
];

type BlockForm = {
  id?: string;
  barber_id: string | null;
  title: string;
  reason: "feriado" | "folga" | "evento" | "manutencao" | "pessoal" | "almoco" | "outro";
  mode: "unico" | "recorrente";
  block_date: string | null;
  recurrence_weekdays: number[];
  starts_on: string | null;
  ends_on: string | null;
  start_time: string;
  end_time: string;
};
const empty: BlockForm = {
  barber_id: null, title: "", reason: "outro", mode: "unico",
  block_date: null, recurrence_weekdays: [], starts_on: null, ends_on: null,
  start_time: "12:00", end_time: "13:00",
};

function Page() {
  const qc = useQueryClient();
  const catalog = useServerFn(getPublicCatalog);
  const listFn = useServerFn(listBlocks);
  const upsertFn = useServerFn(upsertBlock);
  const delFn = useServerFn(deleteBlock);
  const { data: cat } = useQuery({ queryKey: ["catalog"], queryFn: () => catalog({}) });
  const { data: blocks = [] } = useQuery({ queryKey: ["admin", "blocks"], queryFn: () => listFn({}) });
  const barbers = cat?.barbers ?? [];

  const [editing, setEditing] = useState<BlockForm | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const upsertMut = useMutation({
    mutationFn: (v: BlockForm) => upsertFn({ data: {
      id: v.id, barber_id: v.barber_id, title: v.title, reason: v.reason,
      block_date: v.mode === "unico" ? v.block_date : null,
      recurrence_weekdays: v.mode === "recorrente" ? v.recurrence_weekdays : null,
      starts_on: v.mode === "recorrente" ? v.starts_on : null,
      ends_on: v.mode === "recorrente" ? v.ends_on : null,
      start_time: v.start_time, end_time: v.end_time,
    } }),
    onSuccess: () => { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["admin", "blocks"] }); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => { toast.success("Excluído"); qc.invalidateQueries({ queryKey: ["admin", "blocks"] }); setConfirmDel(null); },
    onError: (e: any) => toast.error(e.message),
  });

  function startEdit(b: any) {
    setEditing({
      id: b.id, barber_id: b.barber_id, title: b.title, reason: b.reason,
      mode: b.block_date ? "unico" : "recorrente",
      block_date: b.block_date, recurrence_weekdays: b.recurrence_weekdays ?? [],
      starts_on: b.starts_on, ends_on: b.ends_on,
      start_time: b.start_time.slice(0, 5), end_time: b.end_time.slice(0, 5),
    });
  }

  return (
    <div>
      <PageHeader title="Bloqueios" description="Almoços recorrentes, folgas, feriados e eventos que impedem agendamentos."
        actions={<button onClick={() => setEditing(empty)} className="btn-primary !py-2 text-sm"><Plus className="h-4 w-4" />Novo bloqueio</button>} />

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {blocks.length === 0 && (
          <div className="surface-card p-6 text-center text-sm text-muted-foreground sm:col-span-2">Nenhum bloqueio cadastrado.</div>
        )}
        {blocks.map((b: any) => (
          <div key={b.id} className="surface-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{b.title}</p>
                  <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] uppercase">{b.reason}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {b.barber ? `Barbeiro: ${b.barber.name}` : "Todos os barbeiros"}
                </p>
                <p className="mt-1 text-sm">
                  {b.block_date ? (
                    <>{formatDateBR(b.block_date)} · {b.start_time.slice(0,5)}—{b.end_time.slice(0,5)}</>
                  ) : (
                    <>
                      {(b.recurrence_weekdays ?? []).map((d: number) => WEEKDAY_SHORT[d]).join(", ")}
                      {" · "}{b.start_time.slice(0,5)}—{b.end_time.slice(0,5)}
                      {b.starts_on && <span className="text-muted-foreground"> · desde {formatDateBR(b.starts_on)}</span>}
                      {b.ends_on && <span className="text-muted-foreground"> · até {formatDateBR(b.ends_on)}</span>}
                    </>
                  )}
                </p>
              </div>
              <div className="flex gap-1">
                <button onClick={() => startEdit(b)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-accent"><Pencil className="h-4 w-4" /></button>
                <button onClick={() => setConfirmDel(b.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <BlockModal initial={editing} barbers={barbers} onCancel={() => setEditing(null)} onSave={(v) => upsertMut.mutate(v)} saving={upsertMut.isPending} />
      )}
      {confirmDel && (
        <ConfirmDialog title="Excluir bloqueio?" message="Horários bloqueados voltam a ficar disponíveis."
          onCancel={() => setConfirmDel(null)} onConfirm={() => delMut.mutate(confirmDel)} />
      )}
    </div>
  );
}

function BlockModal({ initial, barbers, onCancel, onSave, saving }: {
  initial: BlockForm; barbers: any[]; onCancel: () => void; onSave: (v: BlockForm) => void; saving: boolean;
}) {
  const [f, setF] = useState<BlockForm>(initial);
  function toggleWd(d: number) {
    const has = f.recurrence_weekdays.includes(d);
    setF({ ...f, recurrence_weekdays: has ? f.recurrence_weekdays.filter((x) => x !== d) : [...f.recurrence_weekdays, d].sort() });
  }
  const valid = f.title && f.start_time < f.end_time && (
    (f.mode === "unico" && !!f.block_date) ||
    (f.mode === "recorrente" && f.recurrence_weekdays.length > 0)
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 overflow-y-auto" onClick={onCancel}>
      <div className="surface-card my-8 w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{initial.id ? "Editar bloqueio" : "Novo bloqueio"}</h2>
        <div className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-semibold">Título</label>
            <input className="field mt-1" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex: Almoço, Feriado municipal..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold">Motivo</label>
              <select className="field mt-1 appearance-none" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value as any })}>
                {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold">Aplica-se a</label>
              <select className="field mt-1 appearance-none" value={f.barber_id ?? ""} onChange={(e) => setF({ ...f, barber_id: e.target.value || null })}>
                <option value="">Todos os barbeiros</option>
                {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold">Tipo</label>
            <div className="mt-1 flex gap-2">
              <button onClick={() => setF({ ...f, mode: "unico" })}
                className={"flex-1 rounded-xl border px-3 py-2 text-sm font-semibold " + (f.mode === "unico" ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                Data única
              </button>
              <button onClick={() => setF({ ...f, mode: "recorrente" })}
                className={"flex-1 rounded-xl border px-3 py-2 text-sm font-semibold " + (f.mode === "recorrente" ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                Recorrente
              </button>
            </div>
          </div>

          {f.mode === "unico" ? (
            <div>
              <label className="text-xs font-semibold">Data</label>
              <input type="date" className="field mt-1" value={f.block_date ?? ""} onChange={(e) => setF({ ...f, block_date: e.target.value || null })} />
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-semibold">Dias da semana</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {WEEKDAY_SHORT.map((label, i) => {
                    const on = f.recurrence_weekdays.includes(i);
                    return (
                      <button key={label} onClick={() => toggleWd(i)}
                        className={"rounded-full border px-3 py-1.5 text-xs font-semibold " + (on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold">Início (opcional)</label>
                  <input type="date" className="field mt-1" value={f.starts_on ?? ""} onChange={(e) => setF({ ...f, starts_on: e.target.value || null })} />
                </div>
                <div>
                  <label className="text-xs font-semibold">Fim (opcional)</label>
                  <input type="date" className="field mt-1" value={f.ends_on ?? ""} onChange={(e) => setF({ ...f, ends_on: e.target.value || null })} />
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold">Início</label>
              <input type="time" className="field mt-1" value={f.start_time} onChange={(e) => setF({ ...f, start_time: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold">Fim</label>
              <input type="time" className="field mt-1" value={f.end_time} onChange={(e) => setF({ ...f, end_time: e.target.value })} />
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="btn-outline !py-2 text-sm">Cancelar</button>
          <button onClick={() => onSave(f)} disabled={!valid || saving} className="btn-primary !py-2 text-sm disabled:opacity-50">{saving ? "Salvando..." : "Salvar"}</button>
        </div>
      </div>
    </div>
  );
}
