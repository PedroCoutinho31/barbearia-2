// Server functions administrativas — TODAS exigem role admin.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Acesso negado: apenas administradores.");
}

// ============ WHO AM I ============
export const getMyAdminStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_roles").select("role").eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    return { userId: context.userId, isAdmin: !!data, email: context.claims.email ?? null };
  });

// ============ AGENDAMENTOS ============
export const listAppointments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("appointments")
      .select("*, barber:barbers(id,name), service:services(id,name,price_cents,duration_min)")
      .order("appt_date", { ascending: false })
      .order("start_time", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const IdInput = z.object({ id: z.string().uuid() });
export const cancelAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("appointments").update({ status: "cancelado" }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const deleteAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("appointments").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ SERVIÇOS ============
const ServiceInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(500).default(""),
  price_cents: z.number().int().min(0),
  duration_min: z.number().int().min(5).max(600),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().default(0),
});
export const upsertService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ServiceInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("services").upsert(data);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const deleteService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    // Soft delete: mantém o serviço no banco (preserva agendamentos históricos)
    // mas o remove da agenda pública e das opções de novos agendamentos.
    const { error } = await context.supabase.from("services").update({ is_active: false }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Catálogo administrativo — inclui itens inativos.
export const getAdminCatalog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [barbers, services, schedules, links] = await Promise.all([
      context.supabase.from("barbers").select("*").order("sort_order"),
      context.supabase.from("services").select("*").order("sort_order"),
      context.supabase.from("barber_schedules").select("*"),
      context.supabase.from("barber_services").select("*"),
    ]);
    return {
      barbers: barbers.data ?? [],
      services: services.data ?? [],
      schedules: schedules.data ?? [],
      links: links.data ?? [],
    };
  });

// ============ BARBEIROS ============
const ScheduleDay = z.object({
  weekday: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
});
const BarberInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  role_title: z.string().max(200).default(""),
  photo_url: z.string().nullable().optional(),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().default(0),
  schedules: z.array(ScheduleDay).default([]),
  service_ids: z.array(z.string().uuid()).default([]),
});
export const upsertBarber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => BarberInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { schedules, service_ids, ...barber } = data;
    const { data: saved, error } = await context.supabase.from("barbers").upsert(barber).select("id").single();
    if (error) throw new Error(error.message);
    const barberId = saved.id;
    await context.supabase.from("barber_schedules").delete().eq("barber_id", barberId);
    if (schedules.length > 0) {
      const rows = schedules.map((s) => ({ ...s, barber_id: barberId }));
      const { error: e2 } = await context.supabase.from("barber_schedules").insert(rows);
      if (e2) throw new Error(e2.message);
    }
    await context.supabase.from("barber_services").delete().eq("barber_id", barberId);
    if (service_ids.length > 0) {
      const rows = service_ids.map((sid) => ({ barber_id: barberId, service_id: sid }));
      const { error: e3 } = await context.supabase.from("barber_services").insert(rows);
      if (e3) throw new Error(e3.message);
    }
    return { id: barberId };
  });
export const deleteBarber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    // Soft delete: mantém o barbeiro (preserva agendamentos históricos e vínculos)
    // mas o esconde da agenda pública e da lista de novos agendamentos.
    const { error } = await context.supabase.from("barbers").update({ is_active: false }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---- Upload de foto do barbeiro (bucket privado → signed URL de longa duração)
const PhotoInput = z.object({
  fileName: z.string().min(1),
  contentType: z.string().min(1),
  base64: z.string().min(1),
});
const SIGNED_URL_TTL = 60 * 60 * 24 * 365 * 10; // 10 anos
export const uploadBarberPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => PhotoInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const ext = (data.fileName.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${crypto.randomUUID()}.${ext}`;
    const buffer = Buffer.from(data.base64, "base64");
    const { error } = await context.supabase.storage.from("barber-photos").upload(path, buffer, {
      contentType: data.contentType,
      upsert: false,
    });
    if (error) throw new Error(error.message);
    const { data: signed, error: se } = await context.supabase.storage
      .from("barber-photos").createSignedUrl(path, SIGNED_URL_TTL);
    if (se || !signed) throw new Error(se?.message ?? "Falha ao gerar URL");
    return { url: signed.signedUrl, path };
  });

const RemovePhotoInput = z.object({ barberId: z.string().uuid() });
export const removeBarberPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => RemovePhotoInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: b } = await context.supabase.from("barbers").select("photo_url").eq("id", data.barberId).maybeSingle();
    const url = b?.photo_url as string | undefined;
    // tentar extrair o path dentro do bucket (best-effort)
    if (url) {
      const m = url.match(/barber-photos\/([^?]+)/);
      if (m?.[1]) {
        await context.supabase.storage.from("barber-photos").remove([m[1]]);
      }
    }
    await context.supabase.from("barbers").update({ photo_url: null }).eq("id", data.barberId);
    return { ok: true };
  });

// ============ HORÁRIOS DE FUNCIONAMENTO ============
const HoursInput = z.object({
  hours: z.array(z.object({
    weekday: z.number().int().min(0).max(6),
    start_time: z.string().regex(/^\d{2}:\d{2}$/),
    end_time: z.string().regex(/^\d{2}:\d{2}$/),
    is_closed: z.boolean(),
  })).length(7),
});
export const saveBusinessHours = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => HoursInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const rows = data.hours.map((h) => ({ ...h, updated_at: new Date().toISOString() }));
    const { error } = await context.supabase.from("business_hours").upsert(rows);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ BLOQUEIOS ============
const BlockInput = z.object({
  id: z.string().uuid().optional(),
  barber_id: z.string().uuid().nullable(),
  title: z.string().min(1).max(200),
  reason: z.enum(["feriado","folga","evento","manutencao","pessoal","almoco","outro"]),
  block_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  recurrence_weekdays: z.array(z.number().int().min(0).max(6)).nullable(),
  starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
});
export const upsertBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => BlockInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("blocks").upsert(data);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const deleteBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("blocks").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
export const listBlocks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("blocks").select("*, barber:barbers(id,name)").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// ============ CONFIGURAÇÕES DA BARBEARIA ============
export const getSettings = createServerFn({ method: "GET" }).handler(async () => {
  // Leitura pública (RLS "settings_read_all" libera para anon) — não precisa de sessão nem de service role.
  const { supabasePublic } = await import("@/integrations/supabase/client.public");
  const { data } = await supabasePublic.from("settings").select("*").eq("id", 1).maybeSingle();
  return data ?? { id: 1, allow_customer_cancellation: true, cancellation_min_hours: 2 };
});

const SettingsInput = z.object({
  allow_customer_cancellation: z.boolean(),
  cancellation_min_hours: z.number().int().min(0).max(72),
});
export const updateSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SettingsInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("settings").upsert({ id: 1, ...data });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ GERENCIAMENTO DE ADMINISTRADORES ============
export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles, error } = await supabaseAdmin
      .from("user_roles").select("user_id, created_at").eq("role", "admin");
    if (error) throw new Error(error.message);
    const result: { user_id: string; email: string; created_at: string; is_me: boolean }[] = [];
    for (const r of roles ?? []) {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(r.user_id);
      result.push({
        user_id: r.user_id,
        email: u.user?.email ?? "(sem e-mail)",
        created_at: r.created_at,
        is_me: r.user_id === context.userId,
      });
    }
    return result.sort((a, b) => a.email.localeCompare(b.email));
  });

export const MAIN_ADMIN_EMAIL = "pedro31macedo@gmail.com";

const AddAdminInput = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  name: z.string().max(120).optional().default(""),
});
export const addAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AddAdminInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Cria (ou reaproveita) o usuário no auth já com senha definida
    let userId: string | null = null;
    const { data: created, error: cErr } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name || undefined },
    });
    if (cErr) {
      // se já existir, atualiza a senha
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const found = list.users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());
      if (!found) throw new Error(cErr.message);
      userId = found.id;
      const { error: uErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        password: data.password,
        email_confirm: true,
      });
      if (uErr) throw new Error(uErr.message);
    } else {
      userId = created.user?.id ?? null;
    }
    if (!userId) throw new Error("Falha ao criar usuário");

    // Concede role admin (idempotente)
    await supabaseAdmin.from("user_roles").upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });

    return { ok: true, userId, email: data.email };
  });

const RemoveAdminInput = z.object({ userId: z.string().uuid() });
export const removeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => RemoveAdminInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) throw new Error("Você não pode remover a si mesmo.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Somente o admin principal pode remover outros administradores
    const { data: me } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (me.user?.email?.toLowerCase() !== MAIN_ADMIN_EMAIL.toLowerCase()) {
      throw new Error("Apenas o administrador principal pode remover administradores.");
    }
    // Nunca remover o admin principal
    const { data: target } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    if (target.user?.email?.toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase()) {
      throw new Error("O administrador principal não pode ser removido.");
    }
    // Não deixar remover o último admin
    const { data: all } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
    if ((all?.length ?? 0) <= 1) throw new Error("É necessário manter pelo menos um administrador.");
    const { error } = await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).eq("role", "admin");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Envia (ou re-envia) o link de definição de senha para um admin existente
export const sendAdminRecoveryLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ email: z.string().email() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const redirectTo = process.env.PUBLIC_SITE_URL
      ? `${process.env.PUBLIC_SITE_URL}/auth`
      : undefined;
    const { data: link, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email: data.email,
      options: redirectTo ? { redirectTo } : undefined,
    });
    if (error) throw new Error(error.message);
    return { ok: true, recoveryLink: link?.properties?.action_link ?? null };
  });

// ============ BOOTSTRAP DO ADMIN PRINCIPAL (protegido por secret) ============
// Chamado uma única vez pelo processo de setup para criar pedro31macedo@gmail.com.
const BootstrapInput = z.object({
  token: z.string().min(1),
  email: z.string().email(),
});
export const bootstrapMainAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => BootstrapInput.parse(d))
  .handler(async ({ data }) => {
    const expected = process.env.BOOTSTRAP_TOKEN;
    if (!expected || data.token !== expected) throw new Error("Token inválido");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let userId: string | null = null;
    const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const existing = list.users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());
    if (existing) {
      userId = existing.id;
    } else {
      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email: data.email,
        email_confirm: true,
      });
      if (error) throw new Error(error.message);
      userId = created.user?.id ?? null;
    }
    if (!userId) throw new Error("Falha ao criar usuário");

    await supabaseAdmin.from("user_roles")
      .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });

    const { data: link, error: lErr } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email: data.email,
    });
    if (lErr) throw new Error(lErr.message);

    return {
      ok: true,
      userId,
      email: data.email,
      recoveryLink: link?.properties?.action_link ?? null,
    };
  });