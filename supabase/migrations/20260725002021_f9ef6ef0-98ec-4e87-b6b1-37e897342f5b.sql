
-- 1) Remove bootstrap trigger (primeiro usuário virava admin automaticamente)
DROP TRIGGER IF EXISTS on_auth_user_created_role ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user_role();

-- 2) manage_token para cada agendamento (link público seguro)
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS manage_token TEXT UNIQUE
    DEFAULT encode(gen_random_bytes(24), 'hex');

-- Backfill de linhas antigas sem token
UPDATE public.appointments
  SET manage_token = encode(gen_random_bytes(24), 'hex')
  WHERE manage_token IS NULL;

ALTER TABLE public.appointments
  ALTER COLUMN manage_token SET NOT NULL;

CREATE INDEX IF NOT EXISTS appointments_manage_token_idx
  ON public.appointments (manage_token);

-- 3) settings — singleton para regras de cancelamento
CREATE TABLE IF NOT EXISTS public.settings (
  id INT PRIMARY KEY DEFAULT 1,
  allow_customer_cancellation BOOLEAN NOT NULL DEFAULT true,
  cancellation_min_hours INT NOT NULL DEFAULT 2,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT settings_singleton CHECK (id = 1)
);

GRANT SELECT ON public.settings TO anon, authenticated;
GRANT ALL ON public.settings TO service_role;

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Settings readable by anyone" ON public.settings;
CREATE POLICY "Settings readable by anyone" ON public.settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Only admins can modify settings" ON public.settings;
CREATE POLICY "Only admins can modify settings" ON public.settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE TRIGGER settings_set_updated
  BEFORE UPDATE ON public.settings
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
