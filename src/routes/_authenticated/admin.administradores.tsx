import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAdmins, addAdmin, removeAdmin, getMyAdminStatus } from "@/lib/admin.functions";
import { PageHeader, ConfirmDialog } from "./admin.agendamentos";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

const MAIN_ADMIN_EMAIL = "pedro31macedo@gmail.com";

export const Route = createFileRoute("/_authenticated/admin/administradores")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAdmins);
  const addFn = useServerFn(addAdmin);
  const rmFn = useServerFn(removeAdmin);
  const meFn = useServerFn(getMyAdminStatus);

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => meFn({}) });
  const { data: admins = [] } = useQuery({ queryKey: ["admins"], queryFn: () => listFn({}) });
  const [showAdd, setShowAdd] = useState(false);
  const [confirmRm, setConfirmRm] = useState<{ userId: string; email: string } | null>(null);

  const isMainAdmin = me?.email?.toLowerCase() === MAIN_ADMIN_EMAIL;

  const addMut = useMutation({
    mutationFn: (v: { email: string; password: string; name: string }) => addFn({ data: v }),
    onSuccess: () => {
      toast.success("Administrador criado");
      qc.invalidateQueries({ queryKey: ["admins"] });
      setShowAdd(false);
    },
    onError: (e: any) => toast.error(e.message),
  });
  const rmMut = useMutation({
    mutationFn: (userId: string) => rmFn({ data: { userId } }),
    onSuccess: () => { toast.success("Removido"); qc.invalidateQueries({ queryKey: ["admins"] }); setConfirmRm(null); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader
        title="Administradores"
        description="Gerencie quem tem acesso ao painel."
        actions={
          <button onClick={() => setShowAdd(true)} className="btn-primary !py-2 text-sm">
            <Plus className="h-4 w-4" />Adicionar administrador
          </button>
        }
      />

      <div className="mt-6 surface-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Criado em</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {admins.length === 0 && (
              <tr><td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">Nenhum administrador.</td></tr>
            )}
            {admins.map((a: any) => {
              const isTargetMain = a.email?.toLowerCase() === MAIN_ADMIN_EMAIL;
              const canRemove = isMainAdmin && !isTargetMain && !a.is_me;
              return (
                <tr key={a.user_id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="font-medium">{a.email}</div>
                    {a.is_me && <span className="text-[10px] uppercase tracking-wide text-primary">Você</span>}
                    {isTargetMain && <span className="ml-2 text-[10px] uppercase tracking-wide text-muted-foreground">Principal</span>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(a.created_at).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3 text-right">
                    {canRemove && (
                      <button
                        onClick={() => setConfirmRm({ userId: a.user_id, email: a.email })}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs hover:border-destructive/60 hover:text-destructive"
                      >
                        <Trash2 className="h-3 w-3" />Remover
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <AddAdminModal
          saving={addMut.isPending}
          onCancel={() => setShowAdd(false)}
          onSave={(v) => addMut.mutate(v)}
        />
      )}
      {confirmRm && (
        <ConfirmDialog
          title="Remover administrador?"
          message={`${confirmRm.email} perderá o acesso ao painel imediatamente.`}
          onCancel={() => setConfirmRm(null)}
          onConfirm={() => rmMut.mutate(confirmRm.userId)}
        />
      )}
    </div>
  );
}

function AddAdminModal({ onCancel, onSave, saving }: { onCancel: () => void; onSave: (v: { email: string; password: string; name: string }) => void; saving: boolean }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const valid = email && password.length >= 8;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onCancel}>
      <div className="surface-card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">Novo administrador</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Defina o e-mail e senha. O novo admin poderá entrar imediatamente.
        </p>
        <div className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-semibold">Nome (opcional)</label>
            <input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-semibold">E-mail</label>
            <input className="field mt-1" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-semibold">Senha (mín. 8 caracteres)</label>
            <input className="field mt-1" type="text" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="btn-outline !py-2 text-sm">Cancelar</button>
          <button onClick={() => onSave({ email, password, name })} disabled={!valid || saving} className="btn-primary !py-2 text-sm disabled:opacity-50">
            {saving ? "Criando..." : "Criar administrador"}
          </button>
        </div>
      </div>
    </div>
  );
}
