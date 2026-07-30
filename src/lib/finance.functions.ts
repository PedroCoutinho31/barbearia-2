// Server functions para Financeiro e Produtos — todas exigem role admin.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase
    .from("user_roles").select("role").eq("user_id", ctx.userId).eq("role", "admin").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Acesso negado: apenas administradores.");
}

const IdInput = z.object({ id: z.string().uuid() });

// ============ PRODUTOS ============

export const listProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("products").select("*").order("sort_order").order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const ProductInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(500).default(""),
  price_cents: z.number().int().min(0),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().default(0),
});
export const upsertProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ProductInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("products").upsert(data);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Delete "inteligente": se nunca vendeu, remove; se já vendeu, apenas desativa.
export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { count } = await context.supabase
      .from("product_sales").select("id", { count: "exact", head: true }).eq("product_id", data.id);
    if ((count ?? 0) > 0) {
      const { error } = await context.supabase.from("products").update({ is_active: false }).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true, softDeleted: true };
    }
    const { error } = await context.supabase.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true, softDeleted: false };
  });

// ============ VENDAS DE PRODUTO ============

const SaleInput = z.object({
  product_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(999),
  barber_id: z.string().uuid().nullable().optional(),
  appointment_id: z.string().uuid().nullable().optional(),
  note: z.string().max(300).optional().default(""),
  // Preço unitário opcional — se não vier, usa o atual do produto.
  unit_price_cents: z.number().int().min(0).optional(),
});
export const createProductSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SaleInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: p, error: pe } = await context.supabase
      .from("products").select("price_cents,is_active").eq("id", data.product_id).maybeSingle();
    if (pe) throw new Error(pe.message);
    if (!p) throw new Error("Produto não encontrado");
    const unit = data.unit_price_cents ?? p.price_cents;
    const total = unit * data.quantity;
    const { error } = await context.supabase.from("product_sales").insert({
      product_id: data.product_id,
      barber_id: data.barber_id ?? null,
      appointment_id: data.appointment_id ?? null,
      quantity: data.quantity,
      unit_price_cents: unit,
      total_cents: total,
      note: data.note ?? "",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteProductSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("product_sales").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ FINANCEIRO ============

const RangeInput = z.object({
  // ISO datetime (inclusive start, exclusive end)
  startISO: z.string(),
  endISO: z.string(),
  barberId: z.string().uuid().nullable().optional(),
});

export const getFinanceReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => RangeInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const startDate = data.startISO.slice(0, 10);
    const endDate = data.endISO.slice(0, 10);

    // ---- Serviços: agendamentos confirmados no intervalo (por appt_date)
    let apptQ = context.supabase
      .from("appointments")
      .select("id, appt_date, start_time, barber_id, service_id, service_price_cents, barber:barbers(id,name), service:services(id,name,price_cents)")
      .eq("status", "confirmado")
      .gte("appt_date", startDate)
      .lte("appt_date", endDate);
    if (data.barberId) apptQ = apptQ.eq("barber_id", data.barberId);
    const { data: appts, error: aErr } = await apptQ;
    if (aErr) throw new Error(aErr.message);

    let servicesRevenue = 0;
    let servicesCount = 0;
    const serviceBreakdown = new Map<string, { name: string; count: number; total_cents: number }>();
    for (const a of (appts ?? []) as any[]) {
      const price = a.service_price_cents ?? a.service?.price_cents ?? 0;
      servicesRevenue += price;
      servicesCount += 1;
      const key = a.service?.id ?? a.service_id;
      const name = a.service?.name ?? "Serviço";
      const cur = serviceBreakdown.get(key) ?? { name, count: 0, total_cents: 0 };
      cur.count += 1;
      cur.total_cents += price;
      serviceBreakdown.set(key, cur);
    }

    // ---- Produtos: vendas no intervalo (por sold_at)
    let saleQ = context.supabase
      .from("product_sales")
      .select("id, quantity, unit_price_cents, total_cents, sold_at, barber_id, product:products(id,name)")
      .gte("sold_at", data.startISO)
      .lt("sold_at", data.endISO);
    if (data.barberId) saleQ = saleQ.eq("barber_id", data.barberId);
    const { data: sales, error: sErr } = await saleQ;
    if (sErr) throw new Error(sErr.message);

    let productsRevenue = 0;
    let productsCount = 0;
    const productBreakdown = new Map<string, { name: string; count: number; total_cents: number }>();
    for (const s of (sales ?? []) as any[]) {
      productsRevenue += s.total_cents ?? 0;
      productsCount += s.quantity ?? 0;
      const key = s.product?.id ?? "?";
      const name = s.product?.name ?? "Produto";
      const cur = productBreakdown.get(key) ?? { name, count: 0, total_cents: 0 };
      cur.count += s.quantity ?? 0;
      cur.total_cents += s.total_cents ?? 0;
      productBreakdown.set(key, cur);
    }

    return {
      services: {
        revenue_cents: servicesRevenue,
        count: servicesCount,
        avg_ticket_cents: servicesCount > 0 ? Math.round(servicesRevenue / servicesCount) : 0,
        breakdown: Array.from(serviceBreakdown.values()).sort((a, b) => b.total_cents - a.total_cents),
      },
      products: {
        revenue_cents: productsRevenue,
        count: productsCount,
        avg_ticket_cents: productsCount > 0 ? Math.round(productsRevenue / productsCount) : 0,
        breakdown: Array.from(productBreakdown.values()).sort((a, b) => b.total_cents - a.total_cents),
      },
      total_revenue_cents: servicesRevenue + productsRevenue,
    };
  });

// Catálogos leves para os selects (barbeiros ativos + inativos com vendas, agendamentos recentes, produtos ativos)
export const getSaleFormOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const today = new Date().toISOString().slice(0, 10);
    const [barbers, products, appts] = await Promise.all([
      context.supabase.from("barbers").select("id,name,is_active").order("sort_order"),
      context.supabase.from("products").select("id,name,price_cents,is_active").eq("is_active", true).order("sort_order").order("name"),
      context.supabase.from("appointments")
        .select("id, appt_date, start_time, client_name, barber:barbers(name), service:services(name)")
        .gte("appt_date", today)
        .order("appt_date").order("start_time").limit(100),
    ]);
    return {
      barbers: barbers.data ?? [],
      products: products.data ?? [],
      appointments: appts.data ?? [],
    };
  });

export const listRecentSales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("product_sales")
      .select("id, quantity, unit_price_cents, total_cents, sold_at, note, product:products(name), barber:barbers(name), appointment:appointments(client_name, appt_date)")
      .order("sold_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
