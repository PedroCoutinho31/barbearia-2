// Server functions públicas: leitura de catálogo, cálculo de slots, criação de agendamento
// e consulta/cancelamento via token seguro para o cliente.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const CatalogInput = z.object({});

export const getPublicCatalog = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => CatalogInput.parse(d ?? {}))
  .handler(async () => {
    // Leitura pública: barbers/services/barber_schedules/barber_services/business_hours
    // têm política "public read" para `anon` — não precisa de service role nem de sessão.
    const { supabasePublic } = await import("@/integrations/supabase/client.public");
    const [barbers, services, schedules, links, hours] = await Promise.all([
      supabasePublic.from("barbers").select("*").eq("is_active", true).order("sort_order"),
      supabasePublic.from("services").select("*").eq("is_active", true).order("sort_order"),
      supabasePublic.from("barber_schedules").select("*"),
      supabasePublic.from("barber_services").select("*"),
      supabasePublic.from("business_hours").select("*").order("weekday"),
    ]);
    return {
      barbers: barbers.data ?? [],
      services: services.data ?? [],
      schedules: schedules.data ?? [],
      links: links.data ?? [],
      hours: hours.data ?? [],
    };
  });

const SlotsInput = z.object({
  barberId: z.string().uuid(),
  serviceId: z.string().uuid(),
  dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export const getAvailableSlots = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => SlotsInput.parse(d))
  .handler(async ({ data }) => {
    // Tudo aqui já é RLS-público (services/barber_schedules/business_hours/blocks têm
    // "public read"; get_busy_slots é uma função SECURITY DEFINER que só devolve
    // start_time/end_time, sem client_name/client_phone) — não precisa de service role.
    const { supabasePublic } = await import("@/integrations/supabase/client.public");
    const { computeAvailableSlots, weekdayFromISO } = await import("./availability.server");
    const weekday = weekdayFromISO(data.dateISO);
    const [svcRes, schedRes, bizRes, apptsRes, blocksRes] = await Promise.all([
      supabasePublic.from("services").select("duration_min,is_active").eq("id", data.serviceId).maybeSingle(),
      supabasePublic.from("barber_schedules").select("*").eq("barber_id", data.barberId).eq("weekday", weekday).maybeSingle(),
      supabasePublic.from("business_hours").select("*").eq("weekday", weekday).maybeSingle(),
      supabasePublic.rpc("get_busy_slots", { p_barber_id: data.barberId, p_date: data.dateISO }),
      supabasePublic.from("blocks").select("*").or(`barber_id.is.null,barber_id.eq.${data.barberId}`),
    ]);
    if (!svcRes.data || !svcRes.data.is_active) return [];
    return computeAvailableSlots({
      dateISO: data.dateISO,
      barberId: data.barberId,
      durationMin: svcRes.data.duration_min,
      schedule: schedRes.data,
      business: bizRes.data,
      appointments: apptsRes.data ?? [],
      blocks: (blocksRes.data ?? []) as any,
    });
  });

const CreateInput = z.object({
  clientName: z.string().min(2).max(120),
  clientPhone: z.string().max(40).optional().default(""),
  barberId: z.string().uuid(),
  serviceId: z.string().uuid(),
  dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});
export const createAppointment = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => CreateInput.parse(d))
  .handler(async ({ data }) => {
    // Leituras: tudo RLS-público (mesma lógica de getAvailableSlots) — sem service role.
    const { supabasePublic } = await import("@/integrations/supabase/client.public");
    const { computeAvailableSlots, weekdayFromISO, timeToMin, minToTime } = await import("./availability.server");
    const weekday = weekdayFromISO(data.dateISO);
    const [svcRes, schedRes, bizRes, apptsRes, blocksRes, barberRes] = await Promise.all([
      supabasePublic.from("services").select("id,name,duration_min,price_cents,is_active").eq("id", data.serviceId).maybeSingle(),
      supabasePublic.from("barber_schedules").select("*").eq("barber_id", data.barberId).eq("weekday", weekday).maybeSingle(),
      supabasePublic.from("business_hours").select("*").eq("weekday", weekday).maybeSingle(),
      supabasePublic.rpc("get_busy_slots", { p_barber_id: data.barberId, p_date: data.dateISO }),
      supabasePublic.from("blocks").select("*").or(`barber_id.is.null,barber_id.eq.${data.barberId}`),
      supabasePublic.from("barbers").select("id,name").eq("id", data.barberId).maybeSingle(),
    ]);
    if (!svcRes.data?.is_active) throw new Error("Serviço indisponível");
    if (!barberRes.data) throw new Error("Barbeiro indisponível");
    const dur = svcRes.data.duration_min;
    const slots = computeAvailableSlots({
      dateISO: data.dateISO,
      barberId: data.barberId,
      durationMin: dur,
      schedule: schedRes.data,
      business: bizRes.data,
      appointments: apptsRes.data ?? [],
      blocks: (blocksRes.data ?? []) as any,
    });
    if (!slots.includes(data.time)) throw new Error("Horário não está mais disponível");
    const startMin = timeToMin(data.time);
    const endTime = minToTime(startMin + dur);
    // INSERT: fica com supabaseAdmin de propósito. A policy "appts: public insert" já
    // permite anon inserir (com checagem semântica via RLS), mas `id` e `manage_token`
    // são gerados pelo banco (DEFAULT gen_random_uuid() / gen_random_bytes) e não há
    // policy de SELECT para anon em appointments — então o .select() que devolve esses
    // valores logo após o insert só funciona com um cliente que tenha leitura elevada.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin
      .from("appointments")
      .insert({
        client_name: data.clientName.trim(),
        client_phone: data.clientPhone ?? "",
        barber_id: data.barberId,
        service_id: data.serviceId,
        appt_date: data.dateISO,
        start_time: data.time,
        end_time: endTime,
        status: "confirmado",
        // Preço "congelado" no momento do agendamento — evita distorcer o histórico
        // financeiro quando o preço do serviço mudar depois.
        service_price_cents: svcRes.data.price_cents,
      } as any)
      .select("id, manage_token")
      .single();
    if (error) throw new Error(error.message);

    // WhatsApp (opcional, sem simulação)
    try {
      if (data.clientPhone) {
        const { sendWhatsApp } = await import("./whatsapp.server");
        const { config } = await import("./barbershop-config");
        const baseUrl = process.env.PUBLIC_SITE_URL ?? "";
        const link = baseUrl ? `${baseUrl}/agendamento/${created.manage_token}` : `/agendamento/${created.manage_token}`;
        await sendWhatsApp({
          to: data.clientPhone,
          message:
            `Olá, ${data.clientName.trim()}! Seu agendamento na ${config.brand.name} foi confirmado!\n\n` +
            `✂️ Serviço: ${svcRes.data.name}\n` +
            `👤 Barbeiro: ${barberRes.data.name}\n` +
            `📅 Data: ${data.dateISO}\n` +
            `🕐 Horário: ${data.time} — ${endTime}\n` +
            `📍 ${config.location.address}\n\n` +
            `Consultar ou cancelar:\n${link}`,
        });
      }
    } catch (e) {
      console.error("[whatsapp] falhou (ignorado):", (e as any)?.message);
    }

    return {
      id: created.id,
      manageToken: created.manage_token as string,
      details: {
        clientName: data.clientName.trim(),
        barberName: barberRes.data.name,
        serviceName: svcRes.data.name,
        price_cents: svcRes.data.price_cents,
        dateISO: data.dateISO,
        startTime: data.time,
        endTime,
      },
    };
  });

// -------- Público via token seguro (link enviado ao cliente) --------

const TokenInput = z.object({ token: z.string().min(10).max(200) });

export const getAppointmentByToken = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => TokenInput.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [apptRes, settingsRes] = await Promise.all([
      supabaseAdmin
        .from("appointments")
        .select("id,manage_token,client_name,client_phone,appt_date,start_time,end_time,status, barber:barbers(name), service:services(name,duration_min,price_cents)")
        .eq("manage_token", data.token)
        .maybeSingle(),
      supabaseAdmin.from("settings").select("*").eq("id", 1).maybeSingle(),
    ]);
    if (!apptRes.data) throw new Error("Agendamento não encontrado");
    const s = settingsRes.data ?? { allow_customer_cancellation: true, cancellation_min_hours: 2 };
    return { appointment: apptRes.data, settings: s };
  });

export const cancelAppointmentByToken = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => TokenInput.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: appt } = await supabaseAdmin
      .from("appointments")
      .select("id,status,appt_date,start_time")
      .eq("manage_token", data.token)
      .maybeSingle();
    if (!appt) throw new Error("Agendamento não encontrado");
    if (appt.status === "cancelado") throw new Error("Este agendamento já está cancelado");

    const { data: s } = await supabaseAdmin.from("settings").select("*").eq("id", 1).maybeSingle();
    const allow = s?.allow_customer_cancellation ?? true;
    const minH = s?.cancellation_min_hours ?? 2;
    if (!allow) throw new Error("Cancelamento pelo cliente está desativado. Entre em contato com a barbearia.");

    const [y, m, d2] = String(appt.appt_date).split("-").map(Number);
    const [hh, mm] = String(appt.start_time).slice(0, 5).split(":").map(Number);
    const apptTs = new Date(y, m - 1, d2, hh, mm).getTime();
    const nowTs = Date.now();
    const hoursLeft = (apptTs - nowTs) / 3_600_000;
    if (hoursLeft < minH) {
      throw new Error(`Prazo mínimo para cancelamento: ${minH}h de antecedência.`);
    }

    const { error } = await supabaseAdmin.from("appointments").update({ status: "cancelado" }).eq("id", appt.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });