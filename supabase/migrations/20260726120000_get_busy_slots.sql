-- Expõe publicamente apenas os horários já ocupados de um barbeiro em uma data,
-- sem liberar SELECT direto na tabela public.appointments (que contém client_name/
-- client_phone) e sem alterar nenhuma das policies de RLS existentes em appointments.
--
-- SECURITY DEFINER: a função roda com o privilégio do dono (postgres), então consegue
-- ler a tabela mesmo com RLS restringindo SELECT a admins — mas o RETURNS TABLE só
-- expõe as duas colunas não sensíveis abaixo. Não há como extrair nome/telefone
-- através dela, pois essas colunas simplesmente não fazem parte do retorno.
CREATE OR REPLACE FUNCTION public.get_busy_slots(p_barber_id uuid, p_date date)
RETURNS TABLE(start_time time, end_time time)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT start_time, end_time
  FROM public.appointments
  WHERE barber_id = p_barber_id
    AND appt_date = p_date
    AND status = 'confirmado';
$$;

-- Revoga qualquer permissão implícita de PUBLIC e concede explicitamente só o EXECUTE
-- da função (não SELECT na tabela) para os papéis usados no fluxo público de agendamento.
REVOKE ALL ON FUNCTION public.get_busy_slots(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_busy_slots(uuid, date) TO anon, authenticated;

COMMENT ON FUNCTION public.get_busy_slots(uuid, date) IS
  'Retorna apenas start_time/end_time de agendamentos confirmados de um barbeiro em uma data. '
  'Usada pelo fluxo público de agendamento para calcular horários livres sem expor client_name/'
  'client_phone nem exigir SUPABASE_SERVICE_ROLE_KEY. As policies de RLS de public.appointments '
  'não são alteradas por esta migration.';
