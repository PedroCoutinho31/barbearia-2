
-- Configurações gerais (linha única, id=1)
CREATE TABLE IF NOT EXISTS public.settings (
  id INT PRIMARY KEY DEFAULT 1,
  allow_customer_cancellation BOOLEAN NOT NULL DEFAULT true,
  cancellation_min_hours INT NOT NULL DEFAULT 2 CHECK (cancellation_min_hours BETWEEN 0 AND 72),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT settings_singleton CHECK (id = 1)
);

GRANT SELECT ON public.settings TO anon;
GRANT SELECT ON public.settings TO authenticated;
GRANT ALL ON public.settings TO service_role;

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "settings_read_all" ON public.settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "settings_admin_write" ON public.settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.settings (id, allow_customer_cancellation, cancellation_min_hours)
VALUES (1, true, 2)
ON CONFLICT (id) DO NOTHING;

-- Token seguro em cada agendamento (para link de gerenciamento pelo cliente)
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS manage_token TEXT NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex');

CREATE UNIQUE INDEX IF NOT EXISTS appointments_manage_token_key ON public.appointments (manage_token);
