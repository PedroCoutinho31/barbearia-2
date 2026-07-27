
-- Revoga execução pública das funções SECURITY DEFINER internas (só triggers/service_role usam)
REVOKE EXECUTE ON FUNCTION public.handle_new_user_role() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;

-- Substitui política permissiva de INSERT em appointments por checagem semântica
DROP POLICY IF EXISTS "appts: public insert" ON public.appointments;
CREATE POLICY "appts: public insert" ON public.appointments
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'confirmado'
    AND end_time > start_time
    AND length(client_name) BETWEEN 2 AND 120
    AND appt_date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
  );
