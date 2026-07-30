import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listProducts, upsertProduct, deleteProduct, createProductSale, listRecentSales, getSaleFormOptions, deleteProductSale } from "@/lib/finance.functions";
import { brlCents, formatDateBR } from "@/lib/format";
import { PageHeader, ConfirmDialog } from "./admin.agendamentos";
import { Plus, Pencil, Trash2, RotateCcw, ShoppingCart } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/produtos")({ component: Page });

type ProductForm = { id?: string; name: string; description: string; price_cents: number; is_active: boolean; sort_order: number };
const emptyProduct: ProductForm = { name: "", description: "", price_cents: 0, is_active: true, sort_order: 0 };

function Page() {
  const qc = useQueryClient();
  const list = useServerFn(listProducts);
  const upsertFn = useServerFn(upsertProduct);
  const deleteFn = useServerFn(deleteProduct);
  const salesFn = useServerFn(listRecentSales);
  const deleteSaleFn = useServerFn(deleteProductSale);

  const { data: products = [] } = useQuery({ queryKey: ["products"], queryFn: () => list({}) });
  const { data: sales = [] } = useQuery({ queryKey: ["product_sales"], queryFn: () => salesFn({}) });

  const [editing, setEditing] = useState<ProductForm | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [confirmDelSale, setConfirmDelSale] = useState<string | null>(null);
  const [selling, setSelling] = useState(false);
  const [tab, setTab] = useState<"ativos" | "inativos">("ativos");

  const visible = useMemo(
    () => (products as any[]).filter((p) => (tab === "ativos" ? p.is_active : !p.is_active)),
    [products, tab],
  );
  const countActive = (products as any[]).filter((p) => p.is_active).length;
  const countInactive = (products as any[]).length - countActive;

  const upsertMut = useMutation({
    mutationFn: (v: ProductForm) => upsertFn({ data: v }),
    onSuccess: () => { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["products"] }); qc.invalidateQueries({ queryKey: ["finance"] }); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: (r: any) => {
      toast.success(r?.softDeleted ? "Produto desativado (havia vendas registradas)" : "Produto removido");
      qc.invalidateQueries({ queryKey: ["products"] });
      setConfirmDel(null);
    },
    onError: (e: any) => toast.error(e.message),
  });
  const delSaleMut = useMutation({
    mutationFn: (id: string) => deleteSaleFn({ data: { id } }),
    onSuccess: () => { toast.success("Venda removida"); qc.invalidateQueries({ queryKey: ["product_sales"] }); qc.invalidateQueries({ queryKey: ["finance"] }); setConfirmDelSale(null); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader
        title="Produtos"
        description="Cadastro de produtos e registro de vendas avulsas."
        actions={
          <div className="flex gap-2">
            <button onClick={() => setSelling(true)} className="btn-outline !py-2 text-sm"><ShoppingCart className="h-4 w-4" />Registrar venda</button>
            <button onClick={() => setEditing(emptyProduct)} className="btn-primary !py-2 text-sm"><Plus className="h-4 w-4" />Novo produto</button>
          </div>
        }
      />

      <div className="mt-6 flex items-center gap-2 text-xs">
        {(["ativos", "inativos"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={"rounded-full border px-3 py-1.5 font-semibold capitalize transition " + (tab === t ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            {t} ({t === "ativos" ? countActive : countInactive})
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {visible.length === 0 ? (
          <div className="surface-card col-span-full p-8 text-center text-sm text-muted-foreground">
            {tab === "ativos" ? "Nenhum produto cadastrado." : "Nenhum produto inativo."}
          </div>
        ) : visible.map((p: any) => (
          <div key={p.id} className={"surface-card p-4 " + (!p.is_active ? "opacity-70" : "")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{p.name}</p>
                  {!p.is_active && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Inativo</span>}
                </div>
                {p.description && <p className="mt-0.5 text-sm text-muted-foreground line-clamp-2">{p.description}</p>}
                <p className="mt-2 text-xs text-muted-foreground">{brlCents(p.price_cents)}</p>
              </div>
              <div className="flex gap-1">
                <button aria-label="Editar" onClick={() => setEditing({ ...p })} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-accent"><Pencil className="h-4 w-4" /></button>
                {p.is_active ? (
                  <button aria-label="Remover" onClick={() => setConfirmDel(p.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                ) : (
                  <button aria-label="Reativar" onClick={() => upsertMut.mutate({ ...p, is_active: true })} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-primary/60 hover:text-primary"><RotateCcw className="h-4 w-4" /></button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-semibold">Vendas recentes</h2>
      <div className="mt-3 surface-card overflow-hidden">
        {sales.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Nenhuma venda registrada.</div>
        ) : (
          <ul className="divide-y divide-border/40">
            {(sales as any[]).map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 p-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{s.quantity}x {s.product?.name ?? "Produto"} <span className="text-muted-foreground">· {brlCents(s.total_cents)}</span></p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {new Date(s.sold_at).toLocaleString("pt-BR")}
                    {s.barber?.name && <> · {s.barber.name}</>}
                    {s.appointment?.client_name && <> · cliente {s.appointment.client_name}</>}
                  </p>
                  {s.note && <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>}
                </div>
                <button aria-label="Excluir venda" onClick={() => setConfirmDelSale(s.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border hover:border-destructive/60 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && (
        <ProductModal initial={editing} onCancel={() => setEditing(null)} onSave={(v) => upsertMut.mutate(v)} saving={upsertMut.isPending} />
      )}
      {selling && <SaleModal onClose={() => setSelling(false)} />}
      {confirmDel && (
        <ConfirmDialog
          title="Remover produto?"
          message="Se já houver vendas, o produto será apenas desativado (preserva o histórico). Caso contrário, será removido definitivamente."
          onCancel={() => setConfirmDel(null)}
          onConfirm={() => delMut.mutate(confirmDel)}
        />
      )}
      {confirmDelSale && (
        <ConfirmDialog
          title="Excluir venda?"
          message="A venda deixa de contar no financeiro. Esta ação não pode ser desfeita."
          onCancel={() => setConfirmDelSale(null)}
          onConfirm={() => delSaleMut.mutate(confirmDelSale)}
        />
      )}
    </div>
  );
}

function ProductModal({ initial, onCancel, onSave, saving }: { initial: ProductForm; onCancel: () => void; onSave: (v: ProductForm) => void; saving: boolean }) {
  const [f, setF] = useState<ProductForm>(initial);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onCancel}>
      <div className="surface-card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{initial.id ? "Editar produto" : "Novo produto"}</h2>
        <div className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-semibold">Nome</label>
            <input className="field mt-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-semibold">Descrição</label>
            <textarea className="field mt-1" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-semibold">Preço (R$)</label>
            <input className="field mt-1" type="number" step="0.01" min={0} value={(f.price_cents / 100).toFixed(2)}
              onChange={(e) => setF({ ...f, price_cents: Math.round(parseFloat(e.target.value || "0") * 100) })} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />
            Ativo (disponível para venda)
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

function SaleModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const optionsFn = useServerFn(getSaleFormOptions);
  const saleFn = useServerFn(createProductSale);
  const { data: options } = useQuery({ queryKey: ["finance", "options"], queryFn: () => optionsFn({}) });

  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [barberId, setBarberId] = useState<string>("");
  const [appointmentId, setAppointmentId] = useState<string>("");
  const [note, setNote] = useState("");
  const [overridePrice, setOverridePrice] = useState<string>("");

  const product = (options?.products ?? []).find((p: any) => p.id === productId) as any;
  const unit = overridePrice !== "" ? Math.round(parseFloat(overridePrice || "0") * 100) : (product?.price_cents ?? 0);
  const total = unit * quantity;

  const mut = useMutation({
    mutationFn: () => saleFn({ data: {
      product_id: productId,
      quantity,
      barber_id: barberId || null,
      appointment_id: appointmentId || null,
      note,
      unit_price_cents: overridePrice !== "" ? unit : undefined,
    } }),
    onSuccess: () => {
      toast.success("Venda registrada");
      qc.invalidateQueries({ queryKey: ["product_sales"] });
      qc.invalidateQueries({ queryKey: ["finance"] });
      onClose();
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div className="surface-card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">Registrar venda de produto</h2>
        <div className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-semibold">Produto</label>
            <select className="field mt-1" value={productId} onChange={(e) => { setProductId(e.target.value); setOverridePrice(""); }}>
              <option value="">Selecione...</option>
              {(options?.products ?? []).map((p: any) => (
                <option key={p.id} value={p.id}>{p.name} — {brlCents(p.price_cents)}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold">Quantidade</label>
              <input className="field mt-1" type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value || "1")))} />
            </div>
            <div>
              <label className="text-xs font-semibold">Preço unitário (R$)</label>
              <input className="field mt-1" type="number" step="0.01" min={0}
                placeholder={product ? (product.price_cents / 100).toFixed(2) : "0,00"}
                value={overridePrice} onChange={(e) => setOverridePrice(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold">Barbeiro (opcional)</label>
            <select className="field mt-1" value={barberId} onChange={(e) => setBarberId(e.target.value)}>
              <option value="">—</option>
              {(options?.barbers ?? []).filter((b: any) => b.is_active).map((b: any) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold">Vincular a um agendamento (opcional)</label>
            <select className="field mt-1" value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)}>
              <option value="">—</option>
              {(options?.appointments ?? []).map((a: any) => (
                <option key={a.id} value={a.id}>
                  {formatDateBR(a.appt_date)} {a.start_time?.slice(0,5)} — {a.client_name} ({a.service?.name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold">Observação</label>
            <input className="field mt-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" />
          </div>
          {productId && (
            <p className="text-sm text-muted-foreground">Total: <span className="font-semibold text-foreground">{brlCents(total)}</span></p>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="btn-outline !py-2 text-sm">Cancelar</button>
          <button onClick={() => mut.mutate()} disabled={!productId || mut.isPending} className="btn-primary !py-2 text-sm disabled:opacity-50">
            {mut.isPending ? "Registrando..." : "Registrar venda"}
          </button>
        </div>
      </div>
    </div>
  );
}
