-- Loja online: subscrições do Stripe (mudança de plano, fim e renovações).
--
-- NÃO CORRER SEM O LEONARDO: é ele que corre esta migração na produção, antes do
-- merge da feature/stripe para a staging.
--
-- 1. plan_purchase.provider_subscription_id: o id da subscrição no
--    fornecedor (Stripe). Serve para saber de que compra é um aviso de
--    «subscrição terminada» ou de renovação.
-- 2. plan_purchase.plan_applied_at: quando o plano da organização mudou por
--    causa desta compra. Uma compra «paid» sem esta data ficou a meio (a app
--    falhou entre marcar o pagamento e mudar o plano): o aviso repetido do
--    Stripe acaba o trabalho.
-- 3. plan_purchase.ended_at: quando esta compra deixou de estar em vigor
--    (a subscrição acabou, ou a organização mudou para outro plano).
--    A compra em vigor de uma organização é a de plan_applied_at mais
--    recente sem ended_at.
-- 4. plan_payment: cada pagamento de uma subscrição (o primeiro e as
--    renovações mensais), um por fatura do fornecedor. É daqui que parte a
--    fatura fiscal (Gestix).
-- 5. plan_purchase.customer_email: o email com que se pagou no Stripe. A
--    Gestix procura os dados de faturação por esse email
--    (GET /api/billing/gestix/buyer).
--
-- Aditiva: não muda nada para as organizações que já existem. O único
-- UPDATE marca como aplicadas as compras já pagas (até hoje, só as do
-- pagamento simulado), para um aviso repetido não voltar a mudar o plano.

alter table public.plan_purchase
  add column if not exists provider_subscription_id text,
  add column if not exists plan_applied_at timestamptz,
  add column if not exists ended_at timestamptz,
  add column if not exists customer_email text;

comment on column public.plan_purchase.customer_email is
  'Email com que se pagou no fornecedor. A Gestix procura a faturação por ele.';

create index if not exists plan_purchase_customer_email_idx
  on public.plan_purchase (lower(customer_email))
  where customer_email is not null;

comment on column public.plan_purchase.provider_subscription_id is
  'Id da subscrição no fornecedor (ex.: sub_… do Stripe).';
comment on column public.plan_purchase.plan_applied_at is
  'Quando o plano da organização mudou por causa desta compra. paid sem esta data = ficou a meio; o aviso repetido acaba o trabalho.';
comment on column public.plan_purchase.ended_at is
  'Quando a compra deixou de estar em vigor (subscrição terminada ou troca de plano).';

update public.plan_purchase
   set plan_applied_at = coalesce(paid_at, updated_at)
 where status = 'paid'
   and plan_applied_at is null;

create unique index if not exists plan_purchase_provider_subscription_key
  on public.plan_purchase (provider, provider_subscription_id)
  where provider_subscription_id is not null;

create index if not exists plan_purchase_org_applied_idx
  on public.plan_purchase (organization_id, plan_applied_at desc)
  where plan_applied_at is not null and ended_at is null;

create table if not exists public.plan_payment (
  id bigint generated always as identity primary key,
  purchase_id bigint not null references public.plan_purchase(id) on delete cascade,
  organization_id integer not null
    references public.organization(id) on delete cascade,
  provider text not null,
  provider_invoice_id text not null,
  billing_reason text,
  currency text not null default 'EUR',
  amount_cents integer not null check (amount_cents >= 0),
  period_start timestamptz,
  period_end timestamptz,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

comment on table public.plan_payment is
  'Pagamentos das subscrições da loja: o primeiro e cada renovação. provider_invoice_id = id da fatura no fornecedor (ex.: in_… do Stripe).';

create unique index if not exists plan_payment_provider_invoice_key
  on public.plan_payment (provider, provider_invoice_id);

create index if not exists plan_payment_org_paid_idx
  on public.plan_payment (organization_id, paid_at desc);

alter table public.plan_payment enable row level security;
revoke all on table public.plan_payment from public, anon, authenticated;
grant select, insert, update, delete on table public.plan_payment to service_role;
