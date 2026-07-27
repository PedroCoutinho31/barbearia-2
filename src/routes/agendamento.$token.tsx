import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getAppointmentByToken, cancelAppointmentByToken } from "@/lib/booking.functions";
import { brlCents, formatDateBR } from "@/lib/format";
import { config } from "@/lib/barbershop-config";
import { CheckCircle2, XCircle, Calendar, Clock, Scissors, User, MapPin } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/agendamento/$token")({
  head: () => ({
    meta: [
      { title: `Meu agendamento — ${config.brand.name}` },
      { name: "description", content: "Consulte ou cancele seu agendamento." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Page,
});

function Page() {
  const { token } = Route.useParams();
  const qc = useQueryClient();
  const getFn = useServerFn(getAppointmentByToken);
  const cancelFn = useServerFn(cancelAppointmentByToken);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["appt", token],
    queryFn: () => getFn({ data: { token } }),
    retry: false,
  });

  const cancelMut = useMutation({
    mutationFn: () => cancelFn({ data: { token } }),
    onSuccess: () => {
      toast.success("Agendamento cancelado. O horário foi liberado.");
      qc.invalidateQueries({ queryKey: ["appt", token] });
      setConfirmCancel(false);
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading) {
    return <Wrapper><p className="text-center text-sm text-muted-foreground">Carregando…</p></Wrapper>;
  }
  if (error || !data) {
    return (
      <Wrapper>
        <div className="text-center">
          <XCircle className="mx-auto h-10 w-10 text-destructive" />
          <h1 className="mt-3 text-xl font-bold">Link inválido</h1>
          <p className="mt-1 text-sm text-muted-foreground">Este agendamento não foi encontrado.</p>
        </div>
      </Wrapper>
    );
  }
  const a = data.appointment as any;
  const cancelled = a.status === "cancelado";
  const settings = data.settings;

  return (
    <Wrapper>
      <div className="text-center">
        {cancelled ? (
          <>
            <XCircle className="mx-auto h-12 w-12 text-destructive" />
            <h1 className="mt-3 text-2xl font-bold">Agendamento cancelado</h1>
            <p className="mt-1 text-sm text-muted-foreground">Este horário foi liberado.</p>
          </>
        ) : (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary-glow" />
            <h1 className="mt-3 text-2xl font-bold">Seu agendamento</h1>
            <p className="mt-1 text-sm text-muted-foreground">{config.brand.name}</p>
          </>
        )}
      </div>

      <dl className="mt-6 divide-y divide-border text-sm">
        <Row icon={<User className="h-4 w-4" />} label="Cliente" value={a.client_name} />
        <Row icon={<Scissors className="h-4 w-4" />} label="Serviço" value={`${a.service?.name} · ${a.service?.duration_min} min · ${brlCents(a.service?.price_cents ?? 0)}`} />
        <Row icon={<User className="h-4 w-4" />} label="Barbeiro" value={a.barber?.name} />
        <Row icon={<Calendar className="h-4 w-4" />} label="Data" value={formatDateBR(a.appt_date)} />
        <Row icon={<Clock className="h-4 w-4" />} label="Horário" value={`${a.start_time.slice(0,5)} — ${a.end_time.slice(0,5)}`} />
        <Row icon={<MapPin className="h-4 w-4" />} label="Endereço" value={config.location.address} />
      </dl>

      {!cancelled && settings.allow_customer_cancellation && (
        <div className="mt-6">
          {confirmCancel ? (
            <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
              <p className="text-sm font-semibold">Confirmar cancelamento?</p>
              <p className="mt-1 text-xs text-muted-foreground">
                O horário será liberado imediatamente. Esta ação não pode ser desfeita.
              </p>
              <div className="mt-3 flex gap-2">
                <button onClick={() => setConfirmCancel(false)} className="btn-outline flex-1 !py-2 text-sm">Voltar</button>
                <button
                  onClick={() => cancelMut.mutate()}
                  disabled={cancelMut.isPending}
                  className="btn-primary flex-1 !py-2 text-sm disabled:opacity-50"
                  style={{ background: "var(--color-destructive)" }}
                >
                  {cancelMut.isPending ? "Cancelando…" : "Sim, cancelar"}
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirmCancel(true)} className="btn-outline w-full">
              Cancelar agendamento
            </button>
          )}
          {settings.cancellation_min_hours > 0 && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Cancelamento permitido até {settings.cancellation_min_hours}h antes do horário.
            </p>
          )}
        </div>
      )}
      {!cancelled && !settings.allow_customer_cancellation && (
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Para cancelar, entre em contato com a barbearia.
        </p>
      )}
    </Wrapper>
  );
}

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-lg px-4 py-10">
        <div className="surface-card p-6">{children}</div>
      </div>
    </div>
  );
}
function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="font-medium">{value}</div>
      </div>
    </div>
  );
}
