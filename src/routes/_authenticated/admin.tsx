import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { config } from "@/lib/barbershop-config";
import { Calendar, Scissors, Users, Clock, Ban, LogOut, Menu, X, Shield, Settings, Sun, Moon, DollarSign, Package } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: `Painel · ${config.brand.name}` },
      { name: "description", content: "Painel administrativo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminLayout,
});

const NAV = [
  { to: "/admin/agendamentos", label: "Agendamentos", icon: Calendar },
  { to: "/admin/financeiro", label: "Financeiro", icon: DollarSign },
  { to: "/admin/servicos", label: "Serviços", icon: Scissors },
  { to: "/admin/produtos", label: "Produtos", icon: Package },
  { to: "/admin/barbeiros", label: "Barbeiros", icon: Users },
  { to: "/admin/horarios", label: "Horários", icon: Clock },
  { to: "/admin/bloqueios", label: "Bloqueios", icon: Ban },
  { to: "/admin/administradores", label: "Administradores", icon: Shield },
  { to: "/admin/configuracoes", label: "Configurações", icon: Settings },
] as const;

function AdminLayout() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [email, setEmail] = useState<string>("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    return (localStorage.getItem("admin-theme") as "light" | "dark") || "light";
  });

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
  }, []);

  useEffect(() => {
    try { localStorage.setItem("admin-theme", theme); } catch {}
  }, [theme]);

  function toggleTheme() {
    setTheme((t) => (t === "light" ? "dark" : "light"));
  }

  async function signOut() {
    await supabase.auth.signOut();
    toast.success("Sessão encerrada");
    navigate({ to: "/auth" });
  }

  const themeClass = theme === "light" ? "admin-light" : "admin-dark";

  return (
    <div className={`${themeClass} min-h-screen bg-background text-foreground`}>
      {/* Mobile top bar */}
      <div className="md:hidden sticky top-0 z-40 flex items-center justify-between border-b border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent">{config.brand.logoEmoji}</span>
          <span className="text-sm font-semibold">{config.brand.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Alternar tema" onClick={toggleTheme} className="grid h-9 w-9 place-items-center rounded-xl border border-border">
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <button aria-label="Menu" onClick={() => setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-xl border border-border">
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex">
        {/* Sidebar desktop */}
        <aside className="hidden md:flex sticky top-0 h-screen w-64 shrink-0 flex-col border-r border-border bg-card">
          <SidebarInner pathname={pathname} email={email} onSignOut={signOut} onNavigate={() => {}} theme={theme} onToggleTheme={toggleTheme} />
        </aside>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="md:hidden fixed inset-0 z-50">
            <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
            <aside className="absolute left-0 top-0 h-full w-72 bg-card border-r border-border shadow-xl flex flex-col">
              <button aria-label="Fechar" onClick={() => setMobileOpen(false)} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg border border-border">
                <X className="h-4 w-4" />
              </button>
              <SidebarInner pathname={pathname} email={email} onSignOut={signOut} onNavigate={() => setMobileOpen(false)} theme={theme} onToggleTheme={toggleTheme} />
            </aside>
          </div>
        )}

        <main className="flex-1 min-w-0">
          <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

function SidebarInner({
  pathname, email, onSignOut, onNavigate, theme, onToggleTheme,
}: { pathname: string; email: string; onSignOut: () => void; onNavigate: () => void; theme: "light" | "dark"; onToggleTheme: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="p-5 border-b border-border flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2 min-w-0">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-lg">{config.brand.logoEmoji}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{config.brand.name}</p>
            <p className="truncate text-xs text-muted-foreground">Painel administrativo</p>
          </div>
        </Link>
        <button
          aria-label="Alternar tema"
          onClick={onToggleTheme}
          className="hidden md:grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border hover:bg-accent"
          title={theme === "light" ? "Ativar modo escuro" : "Ativar modo claro"}
        >
          {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {NAV.map((item) => {
            const active = pathname === item.to || pathname.startsWith(item.to + "/");
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <Link to={item.to} onClick={onNavigate}
                  className={
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition " +
                    (active
                      ? "bg-primary text-primary-foreground shadow-glow"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground")
                  }>
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="border-t border-border p-3">
        {email && <p className="mb-2 truncate px-2 text-xs text-muted-foreground">{email}</p>}
        <button onClick={onSignOut} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
          <LogOut className="h-4 w-4" />Sair
        </button>
      </div>
    </div>
  );
}
