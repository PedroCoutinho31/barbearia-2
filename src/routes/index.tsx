import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { config, WEEKDAY_LABELS } from "@/lib/barbershop-config";
import { brlCents } from "@/lib/format";
import { getPublicCatalog } from "@/lib/booking.functions";
import { Calendar, Clock, Instagram, MapPin, MessageCircle, Phone, Scissors, ShieldCheck, Sparkles } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${config.brand.name} — Barbearia & Agendamento Online` },
      { name: "description", content: `${config.brand.name}: agende seu corte, barba ou combo online. Barbeiros experientes, ambiente moderno.` },
      { property: "og:title", content: `${config.brand.name} — Agendamento online` },
      { property: "og:description", content: config.brand.heroSubtitle || "Reserve seu horário em poucos toques." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const catalog = useServerFn(getPublicCatalog);
  const { data } = useQuery({ queryKey: ["catalog"], queryFn: () => catalog({}) });
  const barbers = data?.barbers ?? [];
  const services = data?.services ?? [];
  const hours = data?.hours ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main>
        <Hero barbersCount={barbers.length} servicesCount={services.length} />
        <Services services={services} />
        <Barbers barbers={barbers} />
        <Gallery />
        <HoursAndLocation hours={hours} />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-lg">{config.brand.logoEmoji}</span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold">{config.brand.name}</p>
            <p className="truncate text-xs text-muted-foreground">{config.brand.tagline}</p>
          </div>
        </Link>
        <Link to="/agendar" className="btn-primary !px-4 !py-2 text-sm">Agendar</Link>
      </div>
    </header>
  );
}

function Hero({ barbersCount, servicesCount }: { barbersCount: number; servicesCount: number }) {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-cover bg-center opacity-40" style={{ backgroundImage: `url(${config.brand.heroImage})` }} aria-hidden />
      <div className="absolute inset-0 -z-10" style={{ background: "var(--gradient-hero)" }} aria-hidden />
      <div className="mx-auto max-w-5xl px-4 pt-16 pb-20 sm:pt-24 sm:pb-28">
        <span className="chip"><Sparkles className="h-3.5 w-3.5" />Agendamento em menos de 1 minuto</span>
        <h1 className="mt-4 whitespace-pre-line text-4xl font-bold leading-[1.05] sm:text-6xl">{config.brand.heroTitle}</h1>
        <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">{config.brand.heroSubtitle}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/agendar" className="btn-primary"><Calendar className="h-4 w-4" />Agendar horário</Link>
          <a href={`https://wa.me/${config.contact.whatsapp}`} target="_blank" rel="noreferrer" className="btn-outline"><MessageCircle className="h-4 w-4" />WhatsApp</a>
        </div>
        <dl className="mt-10 grid grid-cols-3 gap-3 text-center sm:max-w-md">
          <Stat label="Barbeiros" value={String(barbersCount)} />
          <Stat label="Serviços" value={String(servicesCount)} />
          <Stat label="Avaliação" value="4.9" />
        </dl>
      </div>
    </section>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (<div className="surface-card px-3 py-4"><dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-bold">{value}</dd></div>);
}
function SectionHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (<div className="mb-8 max-w-2xl"><span className="chip">{eyebrow}</span><h2 className="mt-3 text-3xl font-bold sm:text-4xl">{title}</h2>{description ? <p className="mt-2 text-muted-foreground">{description}</p> : null}</div>);
}

function Services({ services }: { services: any[] }) {
  return (
    <section id="servicos" className="mx-auto max-w-5xl px-4 py-16 sm:py-20">
      <SectionHeader eyebrow="Serviços" title="Nossos serviços" description="Preços e tempo médio de cada serviço." />
      <ul className="grid gap-3 sm:grid-cols-2">
        {services.map((s) => (
          <li key={s.id} className="surface-card p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2"><Scissors className="h-4 w-4 text-primary-glow" /><h3 className="truncate text-lg font-semibold">{s.name}</h3></div>
                <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                <p className="mt-3 text-xs text-muted-foreground"><Clock className="mr-1 inline h-3 w-3" />{s.duration_min} min</p>
              </div>
              <div className="shrink-0 text-right"><p className="text-lg font-bold">{brlCents(s.price_cents)}</p></div>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-8"><Link to="/agendar" className="btn-primary"><Calendar className="h-4 w-4" />Agendar serviço</Link></div>
    </section>
  );
}

function Barbers({ barbers }: { barbers: any[] }) {
  return (
    <section id="barbeiros" className="mx-auto max-w-5xl px-4 py-16 sm:py-20">
      <SectionHeader eyebrow="Equipe" title="Barbeiros" />
      <ul className="grid gap-4 sm:grid-cols-3">
        {barbers.map((b) => (
          <li key={b.id} className="surface-card overflow-hidden">
            <div className="aspect-square w-full overflow-hidden bg-accent">
              {b.photo_url ? (
                <img src={b.photo_url} alt={b.name} loading="lazy" width={800} height={800} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center text-4xl">💇‍♂️</div>
              )}
            </div>
            <div className="p-4">
              <h3 className="text-lg font-semibold">{b.name}</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">{b.role_title}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Gallery() {
  return (
    <section id="galeria" className="mx-auto max-w-5xl px-4 py-16 sm:py-20">
      <SectionHeader eyebrow="Galeria" title="Melhores cortes de pinda" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {config.gallery.map((g, i) => (
          <div key={i} className="aspect-square overflow-hidden rounded-2xl border border-border">
            <img src={g.src} alt={g.alt} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" />
          </div>
        ))}
      </div>
    </section>
  );
}

function HoursAndLocation({ hours }: { hours: any[] }) {
  return (
    <section id="local" className="mx-auto max-w-5xl px-4 py-16 sm:py-20">
      <SectionHeader eyebrow="Onde & quando" title="Horários e localização" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="surface-card p-5">
          <h3 className="flex items-center gap-2 text-lg font-semibold"><Clock className="h-4 w-4 text-primary-glow" />Horário de funcionamento</h3>
          <ul className="mt-4 divide-y divide-border">
            {hours.map((h) => (
              <li key={h.weekday} className="flex justify-between py-2.5 text-sm">
                <span className="text-muted-foreground">{WEEKDAY_LABELS[h.weekday]}</span>
                <span className="font-medium">{h.is_closed ? "Fechado" : `${h.start_time.slice(0,5)} — ${h.end_time.slice(0,5)}`}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="surface-card overflow-hidden">
          <div className="aspect-video w-full">
            <iframe title="Mapa" src={config.location.mapEmbedUrl} className="h-full w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
          <div className="p-5">
            <h3 className="flex items-center gap-2 text-lg font-semibold"><MapPin className="h-4 w-4 text-primary-glow" />{config.location.city}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{config.location.address}</p>
            <a href={config.location.mapLinkUrl} target="_blank" rel="noreferrer" className="btn-outline mt-4 text-sm">Abrir no mapa</a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Contact() {
  return (
    <section id="contato" className="mx-auto max-w-5xl px-4 py-16 sm:py-20">
      <SectionHeader eyebrow="Contato" title="Fale com a gente" />
      <div className="grid gap-3 sm:grid-cols-3">
        <a href={`https://wa.me/${config.contact.whatsapp}`} target="_blank" rel="noreferrer" className="surface-card flex items-center gap-3 p-5 transition hover:border-primary/50">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent"><MessageCircle className="h-5 w-5 text-primary-glow" /></span>
          <div className="min-w-0"><p className="text-sm text-muted-foreground">WhatsApp</p><p className="truncate font-semibold">{config.contact.phone}</p></div>
        </a>
        <a href={`https://instagram.com/${config.contact.instagram}`} target="_blank" rel="noreferrer" className="surface-card flex items-center gap-3 p-5 transition hover:border-primary/50">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent"><Instagram className="h-5 w-5 text-primary-glow" /></span>
          <div className="min-w-0"><p className="text-sm text-muted-foreground">Instagram</p><p className="truncate font-semibold">@{config.contact.instagram}</p></div>
        </a>
        <a href={`tel:${config.contact.phone}`} className="surface-card flex items-center gap-3 p-5 transition hover:border-primary/50">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent"><Phone className="h-5 w-5 text-primary-glow" /></span>
          <div className="min-w-0"><p className="text-sm text-muted-foreground">Telefone</p><p className="truncate font-semibold">{config.contact.phone}</p></div>
        </a>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border/60 py-8">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-2 px-4 text-center text-sm text-muted-foreground">
        <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /><span>© {new Date().getFullYear()} {config.brand.name}. Todos os direitos reservados.</span></div>
        <Link to="/admin" className="text-xs underline-offset-4 hover:underline">Área do barbeiro</Link>
      </div>
    </footer>
  );
}
