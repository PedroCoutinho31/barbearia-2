import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { config } from "@/lib/barbershop-config";
import { brlCents, formatDateBR } from "@/lib/format";
import { getPublicCatalog, getAvailableSlots, createAppointment } from "@/lib/booking.functions";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Calendar, Check, CheckCircle2, Clock, Scissors, User } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/agendar")({
  head: () => ({
    meta: [
      { title: `Agendar horário — ${config.brand.name}` },
      { name: "description", content: `Escolha barbeiro, serviço, data e horário disponível na ${config.brand.name}.` },
      { property: "og:title", content: `Agendar horário — ${config.brand.name}` },
      { property: "og:description", content: "Reserve seu horário em poucos toques, direto pelo celular." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BookingPage,
});

function nextDays(n: number) {
  const out: string[] = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let i = 0; i < n; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    out.push(`${y}-${m}-${day}`);
  }
  return out;
}

function BookingPage() {
  const navigate = useNavigate();
  const catalog = useServerFn(getPublicCatalog);
  const slotsFn = useServerFn(getAvailableSlots);
  const createFn = useServerFn(createAppointment);
  const { data } = useQuery({ queryKey: ["catalog"], queryFn: () => catalog({}) });

  const [barberId, setBarberId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<null | {
    date: string; time: string; endTime: string; barber: string; service: string; name: string; manageToken: string;
  }>(null);

  const barbers = data?.barbers ?? [];
  const services = data?.services ?? [];
  const links = data?.links ?? [];
  const hours = data?.hours ?? [];
  const schedules = data?.schedules ?? [];

  const barber = useMemo(() => barbers.find((b: any) => b.id === barberId) || null, [barbers, barberId]);
  const availableServices = useMemo(() => {
    if (!barber) return [];
    const ids = new Set(links.filter((l: any) => l.barber_id === barber.id).map((l: any) => l.service_id));
    return services.filter((s: any) => ids.has(s.id));
  }, [barber, services, links]);
  const service = availableServices.find((s: any) => s.id === serviceId) || null;

  const days = useMemo(() => {
    if (!barber) return [];
    const barberWeekdays = new Set(schedules.filter((s: any) => s.barber_id === barber.id).map((s: any) => s.weekday));
    return nextDays(21).filter((iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      const dow = new Date(y, m - 1, d).getDay();
      if (!barberWeekdays.has(dow)) return false;
      const bh = hours.find((h: any) => h.weekday === dow);
      return bh && !bh.is_closed;
    });
  }, [barber, schedules, hours]);

  const { data: slots = [], isFetching: loadingSlots, isError: slotsError } = useQuery({
    queryKey: ["slots", barberId, serviceId, date],
    queryFn: () => slotsFn({ data: { barberId, serviceId, dateISO: date } }),
    enabled: !!(barberId && serviceId && date),
    retry: 1,
  });

  function reset(level: "barber" | "service" | "date") {
    if (level === "barber") { setServiceId(""); setDate(""); setTime(""); }
    if (level === "service") { setDate(""); setTime(""); }
    if (level === "date") { setTime(""); }
  }

  const canConfirm = !!(barber && service && date && time && name.trim().length >= 2);

  async function handleConfirm() {
    if (!canConfirm || !barber || !service) return;
    setSubmitting(true);
    try {
      const res = await createFn({ data: {
        clientName: name.trim(), clientPhone: phone.trim(),
        barberId: barber.id, serviceId: service.id, dateISO: date, time,
      } });
      setConfirmed({
        date, time, endTime: res.details.endTime,
        barber: barber.name, service: service.name, name: name.trim(),
        manageToken: res.manageToken,
      });
      toast.success("Agendamento confirmado!");
    } catch (e: any) {
      toast.error(e.message ?? "Não foi possível concluir o agendamento");
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmed) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <div className="mx-auto max-w-lg px-4 pt-10 pb-16">
          <div className="surface-card p-6 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full" style={{ background: "var(--gradient-primary)" }}>
              <CheckCircle2 className="h-8 w-8 text-primary-foreground" />
            </div>
            <h1 className="mt-4 text-2xl font-bold">Agendamento confirmado</h1>
            <p className="mt-1 text-sm text-muted-foreground">Chegue com 5 minutos de antecedência.</p>
            <dl className="mt-6 divide-y divide-border text-left text-sm">
              <Row label="Cliente" value={confirmed.name} />
              <Row label="Barbeiro" value={confirmed.barber} />
              <Row label="Serviço" value={confirmed.service} />
              <Row label="Data" value={formatDateBR(confirmed.date)} />
              <Row label="Horário" value={`${confirmed.time} — ${confirmed.endTime}`} />
              <Row label="Endereço" value={config.location.address} />
            </dl>
            <div className="mt-4 rounded-xl border border-border bg-muted/40 p-3 text-left text-xs">
              <p className="font-semibold">Link para consultar ou cancelar:</p>
              <Link to="/agendamento/$token" params={{ token: confirmed.manageToken }} className="mt-1 block break-all text-primary-glow underline">
                {typeof window !== "undefined" ? `${window.location.origin}/agendamento/${confirmed.manageToken}` : `/agendamento/${confirmed.manageToken}`}
              </Link>
            </div>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <button onClick={() => navigate({ to: "/" })} className="btn-outline">Voltar ao início</button>
              <button onClick={() => {
                setConfirmed(null); setName(""); setPhone(""); setTime(""); setDate(""); setServiceId(""); setBarberId("");
              }} className="btn-primary">Novo agendamento</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
          <Link to="/" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border hover:bg-accent" aria-label="Voltar">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{config.brand.name}</p>
            <p className="truncate text-xs text-muted-foreground">{config.brand.tagline}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 pt-6 pb-24">
        <h1 className="text-3xl font-bold">💈 Agendar Horário</h1>
        <p className="mt-1 text-sm text-muted-foreground">Escolha o barbeiro, o serviço, a data e o horário disponível.</p>

        <div className="mt-6 space-y-6">
          <Field label="Nome" icon={<User className="h-4 w-4" />}>
            <input className="field" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </Field>

          <Field label="Telefone (opcional)" icon={<User className="h-4 w-4" />}>
            <input className="field" placeholder="(00) 00000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
          </Field>

          <Field label="Barbeiro" icon={<span aria-hidden>💇‍♂️</span>}>
            <select className="field appearance-none" value={barberId} onChange={(e) => { setBarberId(e.target.value); reset("barber"); }}>
              <option value="">Selecione...</option>
              {barbers.map((b: any) => (<option key={b.id} value={b.id}>{b.name}</option>))}
            </select>
            <Hint>{barber ? barber.role_title : "Escolha o barbeiro para carregar os serviços dele."}</Hint>
          </Field>

          <Field label="Serviços" icon={<Scissors className="h-4 w-4" />}>
            <select className="field appearance-none disabled:opacity-60" value={serviceId} onChange={(e) => { setServiceId(e.target.value); reset("service"); }} disabled={!barber}>
              <option value="">{barber ? "Selecione um serviço" : "Escolha o barbeiro primeiro"}</option>
              {availableServices.map((s: any) => (<option key={s.id} value={s.id}>{s.name} — {brlCents(s.price_cents)}</option>))}
            </select>
            <Hint>{service ? `${service.duration_min} min · ${brlCents(service.price_cents)}` : "Selecione o barbeiro para liberar os serviços."}</Hint>
          </Field>

          <Field label="Data do agendamento" icon={<Calendar className="h-4 w-4" />}>
            {!barber || !service ? (
              <div className="field flex items-center text-muted-foreground">Escolha o barbeiro e o serviço primeiro</div>
            ) : (
              <div className="flex snap-x gap-2 overflow-x-auto pb-1">
                {days.map((d) => {
                  const active = d === date;
                  return (
                    <button key={d} onClick={() => { setDate(d); reset("date"); }}
                      className={"snap-start rounded-2xl border px-4 py-3 text-center transition " + (active ? "border-primary bg-primary text-primary-foreground shadow-glow" : "border-border bg-card hover:border-primary/50")}
                      style={active ? { boxShadow: "var(--shadow-glow)" } : undefined}>
                      <div className="text-[10px] uppercase tracking-wide opacity-80">{formatDateBR(d).split(",")[0]}</div>
                      <div className="text-lg font-bold leading-tight">{d.split("-")[2]}</div>
                      <div className="text-[10px] opacity-80">{formatDateBR(d).split(" ").slice(-1)[0]}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </Field>

          <Field label="Horários disponíveis" icon={<Clock className="h-4 w-4" />}>
            {!date ? (
              <div className="field flex items-center text-muted-foreground">Escolha um barbeiro, um serviço e uma data.</div>
            ) : loadingSlots ? (
              <div className="field flex items-center text-muted-foreground">Carregando horários...</div>
            ) : slotsError ? (
              <div className="field flex items-center text-destructive">Não foi possível carregar os horários agora. Tente novamente em instantes.</div>
            ) : slots.length === 0 ? (
              <div className="field flex items-center text-muted-foreground">Nenhum horário disponível nessa data.</div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {slots.map((t: string) => {
                  const active = t === time;
                  return (
                    <button key={t} onClick={() => setTime(t)}
                      className={"rounded-xl border py-3 text-sm font-semibold transition " + (active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50")}>
                      {t}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 text-sm">
            {service ? (
              <>
                <p className="truncate font-semibold">{service.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {date ? formatDateBR(date) : "Selecione data"}{time ? ` · ${time}` : ""}
                </p>
              </>
            ) : (<p className="text-muted-foreground">Complete os campos acima</p>)}
          </div>
          <div className="shrink-0 text-right">
            {service ? (<p className="text-lg font-bold leading-none">{brlCents(service.price_cents)}</p>) : null}
            <button disabled={!canConfirm || submitting} onClick={handleConfirm} className="btn-primary mt-2 !py-2.5 disabled:cursor-not-allowed disabled:opacity-40">
              <Check className="h-4 w-4" />
              {submitting ? "Enviando..." : "Confirmar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-2 flex items-center gap-2 text-sm font-semibold">{icon}{label}</label>
      {children}
    </div>
  );
}
function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-xs text-muted-foreground">{children}</p>;
}
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}