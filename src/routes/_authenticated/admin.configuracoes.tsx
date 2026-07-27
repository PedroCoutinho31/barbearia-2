import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSettings, updateSettings } from "@/lib/admin.functions";
import { PageHeader } from "./admin.agendamentos";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/configuracoes")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const getFn = useServerFn(getSettings);
  const upFn = useServerFn(updateSettings);
  const { data } = useQuery({ queryKey: ["settings"], queryFn: () => getFn({}) });

  const [allow, setAllow] = useState(true);
  const [hours, setHours] = useState(2);

  useEffect(() => {
    if (data) {
      setAllow(data.allow_customer_cancellation);
      setHours(data.cancellation_min_hours);
    }
  }, [data]);

  const mut = useMutation({
    mutationFn: () => upFn({ data: { allow_customer_cancellation: allow, cancellation_min_hours: hours } }),
    onSuccess: () => { toast.success("Configurações salvas"); qc.invalidateQueries({ queryKey: ["settings"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader
        title="Configurações"
        description="Regras gerais que afetam o fluxo público de agendamento."
      />

      <div className="mt-6 surface-card max-w-xl p-6">
        <h2 className="text-base font-semibold">Cancelamento pelo cliente</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Ao confirmar um agendamento, o cliente recebe um link seguro que permite consultar e (opcionalmente) cancelar.
        </p>

        <label className="mt-4 flex items-center gap-3 text-sm">
          <input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} />
          Permitir que o cliente cancele o próprio agendamento
        </label>

        <div className="mt-4">
          <label className="text-xs font-semibold">Prazo mínimo (horas de antecedência)</label>
          <input
            type="number"
            min={0}
            max={72}
            disabled={!allow}
            value={hours}
            onChange={(e) => setHours(Math.max(0, Math.min(72, Number(e.target.value) || 0)))}
            className="field mt-1 max-w-[8rem] disabled:opacity-50"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            0 = pode cancelar até o horário. Ex.: 2 = precisa cancelar com pelo menos 2h de antecedência.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          <button onClick={() => mut.mutate()} disabled={mut.isPending} className="btn-primary !py-2 text-sm disabled:opacity-50">
            {mut.isPending ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
}
