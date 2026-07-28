import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { upsertBarber, deleteBarber, uploadBarberPhoto, getAdminCatalog } from "@/lib/admin.functions";
import { WEEKDAY_SHORT } from "@/lib/barbershop-config";
import { PageHeader, ConfirmDialog } from "./admin.agendamentos";
import { Plus, Pencil, Trash2, Upload, RotateCcw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/barbeiros")({ component: Page });

type BarberForm = {
  id?: string;
  name: string;
  role_title: string;
  photo_url: string | null;
  is_active: boolean;
  sort_order: number;
  schedules: { weekday: number; start_time: string; end_time: string }[];
  service_ids: string[];
};
const empty: BarberForm = { name: "", role_title: "", photo_url: null, is_active: true, sort_order: 0, schedules: [], service_ids: [] };

function Page() {
  const qc = useQueryClient();
  const catalog = useServerFn(getAdminCatalog);
  const upsertFn = useServerFn(upsertBarber);
  const deleteFn = useServerFn(deleteBarber);
  const { data } = useQuery({ queryKey: ["admin", "catalog"], queryFn: () => catalog({}) });
  const allBarbers = data?.barbers ?? [];
  const services = data?.services ?? [];
  const schedules = data?.schedules ?? [];
  const links = data?.links ?? [];

  const [editing, setEditing] = useState<BarberForm | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [tab, setTab] = useState<"ativos" | "inativos">("ativos");

  const barbers = useMemo(
    () => allBarbers.filter((b: any) => (tab === "ativos" ? b.is_active : !b.is_active)),
    [allBarbers, tab],
  );
  const countActive = allBarbers.filter((b: any) => b.is_active).length;
  const countInactive = allBarbers.length - countActive;

  const upsertMut = useMutation({
    mutationFn: (v: BarberForm) => upsertFn({ data: v }),
    onSuccess: () => { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["admin", "catalog"] }); qc.invalidateQueries({ queryKey: ["catalog"] }); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => { toast.success("Barbeiro desativado"); qc.invalidateQueries({ queryKey: ["admin", "catalog"] }); qc.invalidateQueries({ queryKey: ["catalog"] }); setConfirmDel(null); },
    onError: (e: any) => toast.error(e.message),
  });

  function startEdit(b: any) {
    setEditing({
      id: b.id, name: b.name, role_title: b.role_title ?? "", photo_url: b.photo_url,
      is_active: b.is_active, sort_order: b.sort_order,
      schedules: schedules.filter((s: any) => s.barber_id === b.id).map((s: any) => ({ weekday: s.weekday, start_time: s.start_time.slice(0,5), end_time: s.end_time.slice(0,5) })),
      service_ids: links.filter((l: any) => l.barber_id === b.id).map((l: any) => l.service_id),
    });
  }

  function reactivate(b: any) {
    const form: BarberForm = {
      id: b.id, name: b.name, role_title: b.role_title ?? "", photo_url: b.photo_url,
      is_active: true, sort_order: b.sort_order,
      schedules: schedules.filter((s: any) => s.barber_id === b.id).map((s: any) => ({ weekday: s.weekday, start_time: s.start_time.slice(0,5), end_time: s.end_time.slice(0,5) })),
      service_ids: links.filter((l: any) => l.barber_id === b.id).map((l: any) => l.service_id),
    };
    upsertMut.mutate(form);
  }

  return (
    <div>
      <PageHeader title="Barbeiros" description="Time, horários de trabalho e serviços que cada um executa."
        actions={<button onClick={() => setEditing(empty)} className="btn-primary !py-2 text-sm"><Plus className="h-4 w-4" />Novo barbeiro</button>} />

      <div className="mt-6 flex items-center gap-2 text-xs">
        {(["ativos", "inativos"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={"rounded-full border px-3 py-1.5 font-semibold capitalize transition " + (tab === t ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}
          >
            {t} ({t === "ativos" ? countActive : countInactive})
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {barbers.length === 0 ? (
          <div className="surface-card col-span-full p-8 text-center text-sm text-muted-foreground">
            {tab === "ativos" ? "Nenhum barbeiro ativo." : "Nenhum barbeiro inativo."}
          </div>
        ) : barbers.map((b: any) => {
          const bSched = schedules.filter((s: any) => s.barber_id === b.id).map((s: any) => s.weekday);
          return (
            <div key={b.id} className={"surface-card p-4 " + (!b.is_active ? "opacity-70" : "")}>
              <div className="flex items-start gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-accent">
                  {b.photo_url ? <img src={b.photo_url} alt={b.name} className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center text-2xl">💇‍♂️</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold">{b.name}</p>
                    {!b.is_active && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Inativo</span>}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{b.role_title}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <button aria-label="Editar" onClick={() => startEdit(b)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-accent"><Pencil className="h-4 w-4" /></button>
                  {b.is_active ? (
                    <button aria-label="Desativar" onClick={() => setConfirmDel(b.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                  ) : (
                    <button aria-label="Reativar" onClick={() => reactivate(b)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-primary/60 hover:text-primary"><RotateCcw className="h-4 w-4" /></button>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {WEEKDAY_SHORT.map((d, i) => (
                  <span key={d} className={"rounded-md border px-1.5 py-0.5 text-[10px] font-semibold " + (bSched.includes(i) ? "border-primary/50 bg-primary/15 text-primary-glow" : "border-border text-muted-foreground opacity-50")}>{d}</span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <BarberModal
          initial={editing}
          services={services}
          onCancel={() => setEditing(null)}
          onSave={(v) => upsertMut.mutate(v)}
          saving={upsertMut.isPending}
        />
      )}
      {confirmDel && (
        <ConfirmDialog title="Desativar barbeiro?" message="O barbeiro deixa de aparecer para novos agendamentos, mas os agendamentos já feitos são mantidos no histórico. Você pode reativá-lo depois na aba 'inativos'."
          onCancel={() => setConfirmDel(null)} onConfirm={() => delMut.mutate(confirmDel)} />
      )}
    </div>
  );
}

function BarberModal({ initial, services, onCancel, onSave, saving }: {
  initial: BarberForm; services: any[]; onCancel: () => void; onSave: (v: BarberForm) => void; saving: boolean;
}) {
  const [f, setF] = useState<BarberForm>(initial);
  const [uploading, setUploading] = useState(false);
  const uploadFn = useServerFn(uploadBarberPhoto);

  function toggleDay(day: number) {
    const has = f.schedules.some((s) => s.weekday === day);
    if (has) setF({ ...f, schedules: f.schedules.filter((s) => s.weekday !== day) });
    else setF({ ...f, schedules: [...f.schedules, { weekday: day, start_time: "10:00", end_time: "19:00" }].sort((a, b) => a.weekday - b.weekday) });
  }
  function updateDay(day: number, k: "start_time" | "end_time", v: string) {
    setF({ ...f, schedules: f.schedules.map((s) => s.weekday === day ? { ...s, [k]: v } : s) });
  }
  function toggleService(id: string) {
    const has = f.service_ids.includes(id);
    setF({ ...f, service_ids: has ? f.service_ids.filter((x) => x !== id) : [...f.service_ids, id] });
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { toast.error("Imagem muito grande (máx 3MB)"); return; }
    setUploading(true);
    try {
      const base64 = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(",")[1]);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      const { url } = await uploadFn({ data: { fileName: file.name, contentType: file.type, base64 } });
      setF({ ...f, photo_url: url });
      toast.success("Foto enviada");
    } catch (err: any) {
      toast.error(err.message ?? "Falha no upload");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 overflow-y-auto" onClick={onCancel}>
      <div className="surface-card my-8 w-full max-w-2xl p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{initial.id ? "Editar barbeiro" : "Novo barbeiro"}</h2>

        <div className="mt-4 flex gap-4">
          <div className="shrink-0">
            <div className="h-24 w-24 overflow-hidden rounded-2xl bg-accent">
              {f.photo_url ? <img src={f.photo_url} className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center text-4xl">💇‍♂️</div>}
            </div>
            <label className="btn-outline mt-2 inline-flex w-full cursor-pointer !py-1.5 text-xs">
              <Upload className="h-3 w-3" />
              {uploading ? "Enviando..." : "Trocar foto"}
              <input type="file" accept="image/*" className="hidden" onChange={handleFile} disabled={uploading} />
            </label>
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <label className="text-xs font-semibold">Nome</label>
              <input className="field mt-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold">Descrição / especialidade</label>
              <input className="field mt-1" value={f.role_title} onChange={(e) => setF({ ...f, role_title: e.target.value })} placeholder="Ex: Barbeiro sênior · degradês" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />
              Ativo (aparece na agenda pública)
            </label>
          </div>
        </div>

        <div className="mt-6">
          <p className="text-sm font-semibold">Dias e horários de trabalho</p>
          <div className="mt-2 space-y-2">
            {WEEKDAY_SHORT.map((label, i) => {
              const day = f.schedules.find((s) => s.weekday === i);
              return (
                <div key={label} className="flex items-center gap-3 rounded-xl border border-border p-2">
                  <label className="flex w-14 items-center gap-1 text-sm">
                    <input type="checkbox" checked={!!day} onChange={() => toggleDay(i)} />
                    {label}
                  </label>
                  {day ? (
                    <div className="flex items-center gap-2 text-sm">
                      <input type="time" className="field !py-1.5 !px-2" value={day.start_time} onChange={(e) => updateDay(i, "start_time", e.target.value)} />
                      <span className="text-muted-foreground">até</span>
                      <input type="time" className="field !py-1.5 !px-2" value={day.end_time} onChange={(e) => updateDay(i, "end_time", e.target.value)} />
                    </div>
                  ) : <span className="text-xs text-muted-foreground">Não trabalha</span>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6">
          <p className="text-sm font-semibold">Serviços que executa</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {services.map((s: any) => {
              const on = f.service_ids.includes(s.id);
              return (
                <button key={s.id} onClick={() => toggleService(s.id)}
                  className={"rounded-full border px-3 py-1.5 text-xs font-semibold transition " + (on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
                  {s.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="btn-outline !py-2 text-sm">Cancelar</button>
          <button onClick={() => onSave(f)} disabled={!f.name || saving} className="btn-primary !py-2 text-sm disabled:opacity-50">{saving ? "Salvando..." : "Salvar"}</button>
        </div>
      </div>
    </div>
  );
}
