import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { upsertService, deleteService, getAdminCatalog } from "@/lib/admin.functions";
import { brlCents } from "@/lib/format";
import { PageHeader, ConfirmDialog } from "./admin.agendamentos";
import { Plus, Pencil, Trash2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/servicos")({ component: Page });

type ServiceForm = { id?: string; name: string; description: string; price_cents: number; duration_min: number; is_active: boolean; sort_order: number };
const empty: ServiceForm = { name: "", description: "", price_cents: 0, duration_min: 30, is_active: true, sort_order: 0 };

function Page() {
  const qc = useQueryClient();
  const catalog = useServerFn(getAdminCatalog);
  const upsertFn = useServerFn(upsertService);
  const deleteFn = useServerFn(deleteService);
  const { data } = useQuery({ queryKey: ["admin", "catalog"], queryFn: () => catalog({}) });
  const allServices = data?.services ?? [];

  const [editing, setEditing] = useState<ServiceForm | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [tab, setTab] = useState<"ativos" | "inativos">("ativos");

  const services = useMemo(
    () => allServices.filter((s: any) => (tab === "ativos" ? s.is_active : !s.is_active)),
    [allServices, tab],
  );
  const countActive = allServices.filter((s: any) => s.is_active).length;
  const countInactive = allServices.length - countActive;

  const upsertMut = useMutation({
    mutationFn: (v: ServiceForm) => upsertFn({ data: v }),
    onSuccess: () => { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["admin", "catalog"] }); qc.invalidateQueries({ queryKey: ["catalog"] }); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => { toast.success("Serviço desativado"); qc.invalidateQueries({ queryKey: ["admin", "catalog"] }); qc.invalidateQueries({ queryKey: ["catalog"] }); setConfirmDel(null); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Serviços" description="Cadastre nome, preço e duração dos serviços."
        actions={<button onClick={() => setEditing(empty)} className="btn-primary !py-2 text-sm"><Plus className="h-4 w-4" />Novo serviço</button>} />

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

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {services.length === 0 ? (
          <div className="surface-card col-span-full p-8 text-center text-sm text-muted-foreground">
            {tab === "ativos" ? "Nenhum serviço ativo." : "Nenhum serviço inativo."}
          </div>
        ) : services.map((s: any) => (
          <div key={s.id} className={"surface-card p-4 " + (!s.is_active ? "opacity-70" : "")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{s.name}</p>
                  {!s.is_active && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Inativo</span>}
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground line-clamp-2">{s.description}</p>
                <p className="mt-2 text-xs text-muted-foreground">{s.duration_min} min · {brlCents(s.price_cents)}</p>
              </div>
              <div className="flex gap-1">
                <button aria-label="Editar" onClick={() => setEditing({ ...s })} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-accent"><Pencil className="h-4 w-4" /></button>
                {s.is_active ? (
                  <button aria-label="Desativar" onClick={() => setConfirmDel(s.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                ) : (
                  <button aria-label="Reativar" onClick={() => upsertMut.mutate({ ...s, is_active: true })} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-primary/60 hover:text-primary"><RotateCcw className="h-4 w-4" /></button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <ServiceModal
          initial={editing}
          onCancel={() => setEditing(null)}
          onSave={(v) => upsertMut.mutate(v)}
          saving={upsertMut.isPending}
        />
      )}

      {confirmDel && (
        <ConfirmDialog
          title="Desativar serviço?"
          message="O serviço deixa de aparecer para novos agendamentos, mas os agendamentos já feitos são mantidos no histórico. Você pode reativá-lo depois na aba 'inativos'."
          onCancel={() => setConfirmDel(null)}
          onConfirm={() => delMut.mutate(confirmDel)}
        />
      )}
    </div>
  );
}

function ServiceModal({ initial, onCancel, onSave, saving }: { initial: ServiceForm; onCancel: () => void; onSave: (v: ServiceForm) => void; saving: boolean }) {
  const [f, setF] = useState<ServiceForm>(initial);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onCancel}>
      <div className="surface-card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{initial.id ? "Editar serviço" : "Novo serviço"}</h2>
        <div className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-semibold">Nome</label>
            <input className="field mt-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-semibold">Descrição</label>
            <textarea className="field mt-1" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold">Preço (R$)</label>
              <input className="field mt-1" type="number" step="0.01" min={0} value={(f.price_cents / 100).toFixed(2)} onChange={(e) => setF({ ...f, price_cents: Math.round(parseFloat(e.target.value || "0") * 100) })} />
            </div>
            <div>
              <label className="text-xs font-semibold">Duração (min)</label>
              <input className="field mt-1" type="number" min={5} step={5} value={f.duration_min} onChange={(e) => setF({ ...f, duration_min: parseInt(e.target.value || "0") })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />
            Ativo (disponível para agendamento)
          </label>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="btn-outline !py-2 text-sm">Cancelar</button>
          <button onClick={() => onSave(f)} disabled={!f.name || saving} className="btn-primary !py-2 text-sm disabled:opacity-50">{saving ? "Salvando..." : "Salvar"}</button>
        </div>
      </div>
    </div>
  );
}
