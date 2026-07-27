import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { config } from "@/lib/barbershop-config";

const searchSchema = z.object({ redirect: z.string().optional() });

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: `Acesso administrativo — ${config.brand.name}` },
      { name: "description", content: "Login do painel administrativo da barbearia." },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (s) => searchSchema.parse(s),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/auth" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    // Se voltou de link de recovery, o hash contém type=recovery
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (hash.includes("type=recovery")) {
      setRecovery(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: search.redirect || "/admin" });
    });
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast.success("Bem-vindo!");
      navigate({ to: search.redirect || "/admin" });
    } catch (err: any) {
      toast.error(err.message ?? "Falha no login");
    } finally {
      setBusy(false);
    }
  }

  async function handleSetPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast.success("Senha definida! Você já está autenticado.");
      navigate({ to: "/admin" });
    } catch (err: any) {
      toast.error(err.message ?? "Falha ao definir senha");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-background text-foreground px-4">
      <div className="w-full max-w-sm surface-card p-6">
        <Link to="/" className="text-xs text-muted-foreground hover:underline">← Voltar ao site</Link>
        <div className="mt-3 flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-lg">
            {config.brand.logoEmoji}
          </span>
          <div>
            <p className="text-sm font-semibold">{config.brand.name}</p>
            <p className="text-xs text-muted-foreground">Painel administrativo</p>
          </div>
        </div>

        {recovery ? (
          <>
            <h1 className="mt-6 text-xl font-bold">Definir nova senha</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Crie uma senha para acessar o painel. Você poderá alterá-la depois.
            </p>
            <form onSubmit={handleSetPassword} className="mt-4 space-y-3">
              <input
                className="field"
                type="password"
                required
                minLength={8}
                placeholder="Nova senha (mín. 8 caracteres)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-50">
                {busy ? "Salvando..." : "Salvar e entrar"}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-xl font-bold">Entrar</h1>
            <p className="mt-1 text-xs text-muted-foreground">Acesso restrito a administradores.</p>
            <form onSubmit={handleLogin} className="mt-4 space-y-3">
              <input className="field" type="email" required placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              <input className="field" type="password" required placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-50">
                {busy ? "Entrando..." : "Entrar"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
