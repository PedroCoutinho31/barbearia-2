Vou preservar toda a estrutura atual (banco, RLS, agendamento, layout light) e implementar os ajustes em blocos independentes.

## 1. Autenticação de administradores independente
- Manter Supabase Auth (é o backend do próprio projeto, não depende de conta Lovable).
- Remover trigger `handle_new_user_role` que promove o 1º usuário a admin (evita bootstrap acidental) e remover o modo "bootstrap" da página `/auth` — a página fica só login.
- Criar o admin principal via seed idempotente no backend usando `supabaseAdmin.auth.admin.createUser` para `pedro31macedo@gmail.com` (server function protegida por secret + rota `/api/public/bootstrap-admin` chamada uma única vez), e enviar link de recuperação por e-mail para você definir a senha. Senha inicial nunca aparece no repo.
- Nova seção **Administradores** no painel (rota `/admin/administradores`, só visível/acessível a admin):
  - Listar admins (join `user_roles` + `auth.users` via server fn com `supabaseAdmin`).
  - "Adicionar administrador": cria usuário via Admin API, insere role `admin`, envia link de convite (recovery/invite) e notifica o admin principal por e-mail.
  - Remover/desativar administrador (com confirmação, impedir remover a si mesmo e o último admin).
- Tudo validado no backend via `requireSupabaseAuth` + checagem `has_role(userId,'admin')` antes de qualquer operação sensível.

## 2. E-mails (Lovable Emails)
- Rodar `scaffold_auth_email_templates` para personalizar convite/recovery/magic link com o branding.
- Rodar `scaffold_transactional_email_templates` para:
  - Notificação ao admin principal quando novo admin é criado.
  - Confirmação de agendamento ao cliente (com link seguro).
- WhatsApp: deixar módulo `src/lib/whatsapp.server.ts` estruturado (interface `sendWhatsApp`), lendo `WHATSAPP_PROVIDER`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` do env. Se não configurado, faz no-op e loga. Sem simulação falsa.

## 3. Fotos dos barbeiros
- Tornar bucket `barber-photos` **público** (leitura anônima). Escrita/update/delete continua restrita a admin via RLS já existente em `storage.objects`.
- Server fn `uploadBarberPhoto` já grava via `supabaseAdmin`; passa a retornar `getPublicUrl` (funciona em qualquer dispositivo/reload).
- Adicionar botão "Remover foto" no modal do barbeiro (limpa `photo_url` no banco; opcionalmente deleta o objeto).
- Verificar limite de upload no mobile (aumentar aceitação de HEIC via `image/*` já cobre; manter cap de 5MB e mensagem clara).

## 4. Cancelamento pelo cliente (link seguro)
- Migration:
  - Adicionar `manage_token TEXT UNIQUE` em `appointments` (default `encode(gen_random_bytes(24), 'hex')`).
  - Backfill nas linhas existentes.
  - Configuração da barbearia: nova tabela `settings` (singleton) com `allow_customer_cancellation BOOLEAN`, `cancellation_min_hours INT` — CRUD só admin.
- Server route pública `src/routes/api/public/appointment/$token` (GET + POST cancel) — usa `supabaseAdmin`, valida token, respeita regra de prazo, muda status para `cancelled` e libera horário (a lógica de disponibilidade já ignora `cancelled`).
- Rota pública `src/routes/agendamento.$token.tsx` (não em `_authenticated`) que mostra detalhes + botão cancelar com confirmação.
- Tela de sucesso em `/agendar` mostra todos os detalhes (nome, serviço, barbeiro, data, início, fim = início+duração, endereço) e exibe o link seguro.
- Painel `/admin/configuracoes` (ou seção nova em Horários) para configurar `allow_customer_cancellation` e `cancellation_min_hours`.

## 5. Lógica de agendamento
Já está implementada em `src/lib/availability.server.ts` respeitando duração, horário do barbeiro, horário da barbearia, bloqueios específicos/gerais e agendamentos existentes. Vou:
- Revisar e adicionar teste rápido via script para o cenário do exemplo (15:30 60min bloqueia 16:00 no mesmo barbeiro, mas não em outro).
- Garantir re-validação server-side no `createAppointment` (checar novamente overlap antes do insert dentro de uma transação leve).

## 6. Design do painel
Já aplicado tema `.admin-light` (fundo neutro, sidebar clara, Instrument Serif nos títulos). Vou refinar:
- Ajustar `styles.css` para tons mais brancos (aproximar das referências), inputs mais claros, chips e cards com sombra suave.
- Garantir responsividade em tablet (grid 2 col) sem quebrar mobile.
- Nenhuma mudança em `/` e `/agendar` além da tela de sucesso.

## 7. Independência do Lovable
- Nada acima requer conta Lovable para admins/clientes finais.
- Documentar em `README.md` as variáveis de ambiente para produção (WhatsApp opcional, e-mail já vem via Lovable Cloud/Resend do próprio projeto).

## Ordem de execução
1. Migration (settings, manage_token, drop trigger bootstrap).
2. Storage: bucket público + fn upload retorna public URL + remover foto.
3. Server fns: admin CRUD, settings, cancel público, bootstrap admin principal.
4. E-mails: scaffold auth + transactional, wire convite + notificação + confirmação.
5. UI: `/admin/administradores`, `/admin/configuracoes`, `/agendamento/$token`, refinar sucesso do `/agendar`, remover bootstrap de `/auth`.
6. Verificação: build + smoke test do fluxo de agendamento + cancelamento.

## O que preciso de você depois
- Confirmar recebimento do e-mail de recovery em `pedro31macedo@gmail.com` para definir a senha do admin principal.
- Quando quiser ativar WhatsApp: fornecer provider (Meta Cloud API ou Twilio) e eu peço as credenciais via `add_secret`.
