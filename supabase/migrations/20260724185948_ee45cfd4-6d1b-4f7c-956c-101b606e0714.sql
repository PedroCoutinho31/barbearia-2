
-- ============ Enum de roles ============
CREATE TYPE public.app_role AS ENUM ('admin', 'staff');

-- ============ user_roles ============
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Trigger: primeiro user cadastrado vira admin
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- ============ Helper updated_at ============
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- ============ services ============
CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  duration_min integer NOT NULL CHECK (duration_min > 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.services TO authenticated;
GRANT ALL ON public.services TO service_role;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "services: public read" ON public.services FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "services: admin write" ON public.services FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER services_updated_at BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- ============ barbers ============
CREATE TABLE public.barbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role_title text NOT NULL DEFAULT '',
  photo_url text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.barbers TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.barbers TO authenticated;
GRANT ALL ON public.barbers TO service_role;
ALTER TABLE public.barbers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "barbers: public read" ON public.barbers FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "barbers: admin write" ON public.barbers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER barbers_updated_at BEFORE UPDATE ON public.barbers
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- ============ barber_schedules (por dia da semana) ============
CREATE TABLE public.barber_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barber_id uuid NOT NULL REFERENCES public.barbers(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  UNIQUE (barber_id, weekday),
  CHECK (end_time > start_time)
);
GRANT SELECT ON public.barber_schedules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.barber_schedules TO authenticated;
GRANT ALL ON public.barber_schedules TO service_role;
ALTER TABLE public.barber_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "barber_schedules: public read" ON public.barber_schedules FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "barber_schedules: admin write" ON public.barber_schedules FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ barber_services ============
CREATE TABLE public.barber_services (
  barber_id uuid NOT NULL REFERENCES public.barbers(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  PRIMARY KEY (barber_id, service_id)
);
GRANT SELECT ON public.barber_services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.barber_services TO authenticated;
GRANT ALL ON public.barber_services TO service_role;
ALTER TABLE public.barber_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "barber_services: public read" ON public.barber_services FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "barber_services: admin write" ON public.barber_services FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ business_hours ============
CREATE TABLE public.business_hours (
  weekday smallint PRIMARY KEY CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL DEFAULT '09:00',
  end_time time NOT NULL DEFAULT '19:00',
  is_closed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
GRANT SELECT ON public.business_hours TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.business_hours TO authenticated;
GRANT ALL ON public.business_hours TO service_role;
ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;
CREATE POLICY "business_hours: public read" ON public.business_hours FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "business_hours: admin write" ON public.business_hours FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ blocks (bloqueios) ============
CREATE TABLE public.blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barber_id uuid REFERENCES public.barbers(id) ON DELETE CASCADE, -- null = todos
  title text NOT NULL DEFAULT 'Bloqueio',
  reason text NOT NULL DEFAULT 'outro', -- feriado|folga|evento|manutencao|pessoal|almoco|outro
  block_date date, -- se preenchido: data específica
  recurrence_weekdays smallint[], -- se preenchido: recorrente semanal
  starts_on date, -- para recorrentes
  ends_on date,   -- para recorrentes
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  CHECK (block_date IS NOT NULL OR recurrence_weekdays IS NOT NULL)
);
GRANT SELECT ON public.blocks TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.blocks TO authenticated;
GRANT ALL ON public.blocks TO service_role;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "blocks: public read" ON public.blocks FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "blocks: admin write" ON public.blocks FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- ============ appointments ============
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name text NOT NULL,
  client_phone text NOT NULL DEFAULT '',
  barber_id uuid NOT NULL REFERENCES public.barbers(id) ON DELETE RESTRICT,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  appt_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status text NOT NULL DEFAULT 'confirmado' CHECK (status IN ('confirmado','cancelado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
CREATE INDEX idx_appts_barber_date ON public.appointments(barber_id, appt_date) WHERE status = 'confirmado';
GRANT SELECT, INSERT ON public.appointments TO anon, authenticated;
GRANT UPDATE, DELETE ON public.appointments TO authenticated;
GRANT ALL ON public.appointments TO service_role;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
-- Público pode ler agendamentos apenas para verificação de disponibilidade (sem dados sensíveis expostos via server function separada)
-- Optamos por NÃO permitir SELECT público para não vazar nome/telefone; a checagem de slot é feita server-side com service role.
CREATE POLICY "appts: admin read" ON public.appointments FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "appts: public insert" ON public.appointments FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "appts: admin update" ON public.appointments FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "appts: admin delete" ON public.appointments FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

-- ============ SEED (dados iniciais do template) ============
-- business_hours: seg fechado, ter-sex 10-20, sáb 9-19, dom 10-16
INSERT INTO public.business_hours (weekday, start_time, end_time, is_closed) VALUES
  (0,'10:00','16:00', false),
  (1,'09:00','19:00', true),
  (2,'10:00','20:00', false),
  (3,'10:00','20:00', false),
  (4,'10:00','20:00', false),
  (5,'10:00','20:00', false),
  (6,'09:00','19:00', false);

-- services
INSERT INTO public.services (id, name, description, price_cents, duration_min, sort_order) VALUES
  ('11111111-1111-1111-1111-111111111101','Corte Masculino','Corte na tesoura ou máquina, finalizado com styling.',4000,30,1),
  ('11111111-1111-1111-1111-111111111102','Barba Completa','Toalha quente, óleo e navalha.',4500,30,2),
  ('11111111-1111-1111-1111-111111111103','Combo Corte + Barba','O clássico. Cabelo e barba alinhados no mesmo dia.',9500,60,3),
  ('11111111-1111-1111-1111-111111111104','Pigmentação de Barba','Preenche falhas e realça o desenho da sua barba.',7000,45,4),
  ('11111111-1111-1111-1111-111111111105','Sobrancelha na Navalha','Ajuste do desenho da sobrancelha com navalha.',2500,15,5);

-- barbers
INSERT INTO public.barbers (id, name, role_title, sort_order) VALUES
  ('22222222-2222-2222-2222-222222222201','Rafael Souza','Barbeiro sênior · degradês',1),
  ('22222222-2222-2222-2222-222222222202','Marcos Lima','Especialista em barba clássica',2),
  ('22222222-2222-2222-2222-222222222203','Bruno Alves','Cortes modernos',3);

-- Rafael: ter-sáb 10-20
INSERT INTO public.barber_schedules (barber_id, weekday, start_time, end_time) VALUES
  ('22222222-2222-2222-2222-222222222201',2,'10:00','20:00'),
  ('22222222-2222-2222-2222-222222222201',3,'10:00','20:00'),
  ('22222222-2222-2222-2222-222222222201',4,'10:00','20:00'),
  ('22222222-2222-2222-2222-222222222201',5,'10:00','20:00'),
  ('22222222-2222-2222-2222-222222222201',6,'10:00','20:00'),
  -- Marcos: dom, ter-sáb 11-19
  ('22222222-2222-2222-2222-222222222202',0,'11:00','19:00'),
  ('22222222-2222-2222-2222-222222222202',2,'11:00','19:00'),
  ('22222222-2222-2222-2222-222222222202',3,'11:00','19:00'),
  ('22222222-2222-2222-2222-222222222202',4,'11:00','19:00'),
  ('22222222-2222-2222-2222-222222222202',5,'11:00','19:00'),
  ('22222222-2222-2222-2222-222222222202',6,'11:00','19:00'),
  -- Bruno: qua-sáb 12-20
  ('22222222-2222-2222-2222-222222222203',3,'12:00','20:00'),
  ('22222222-2222-2222-2222-222222222203',4,'12:00','20:00'),
  ('22222222-2222-2222-2222-222222222203',5,'12:00','20:00'),
  ('22222222-2222-2222-2222-222222222203',6,'12:00','20:00');

-- barber_services
INSERT INTO public.barber_services (barber_id, service_id) VALUES
  ('22222222-2222-2222-2222-222222222201','11111111-1111-1111-1111-111111111101'),
  ('22222222-2222-2222-2222-222222222201','11111111-1111-1111-1111-111111111102'),
  ('22222222-2222-2222-2222-222222222201','11111111-1111-1111-1111-111111111103'),
  ('22222222-2222-2222-2222-222222222201','11111111-1111-1111-1111-111111111104'),
  ('22222222-2222-2222-2222-222222222202','11111111-1111-1111-1111-111111111102'),
  ('22222222-2222-2222-2222-222222222202','11111111-1111-1111-1111-111111111103'),
  ('22222222-2222-2222-2222-222222222202','11111111-1111-1111-1111-111111111104'),
  ('22222222-2222-2222-2222-222222222202','11111111-1111-1111-1111-111111111105'),
  ('22222222-2222-2222-2222-222222222203','11111111-1111-1111-1111-111111111101'),
  ('22222222-2222-2222-2222-222222222203','11111111-1111-1111-1111-111111111103'),
  ('22222222-2222-2222-2222-222222222203','11111111-1111-1111-1111-111111111105');
