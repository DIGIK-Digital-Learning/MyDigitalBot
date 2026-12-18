-- Loja online: «Plano e pagamento» (Ativar plano).
--
-- 1. plan.is_purchasable: os planos que um cliente pode comprar sozinho
--    (Starter, Growth e Pro). A Demo, o Enterprise («Falar connosco») e o
--    Interno ficam de fora.
-- 2. organization_billing: os dados de faturação (nome, NIF, morada),
--    pedidos só ao pagar (decidido a 15/12). Numa tabela à parte, só para o
--    servidor: os membros da organização não os leem pela base de dados.
--    Vende-se só a empresas, de todos os países, em euros (18/12). Empresas
--    noutro país da UE: NIF europeu confirmado no VIES (vies_name e
--    vies_checked_at).
-- 3. plan_purchase: cada compra de um plano e o seu estado. O fornecedor de
--    pagamento (hoje «simulated»; depois «stripe», do Diogo) confirma ou
--    falha a compra, e só então o plano da organização muda.
--
-- Aditiva: não muda nada para as organizações que já existem.

alter table public.plan
  add column if not exists is_purchasable boolean not null default false;

update public.plan
   set is_purchasable = true
 where name in ('Starter', 'Growth', 'Pro');

create table if not exists public.organization_billing (
  organization_id integer primary key
    references public.organization(id) on delete cascade,
  company_name text not null,
  vat_number text,
  address text not null,
  postal_code text,
  city text not null,
  region text,
  country text not null,
  vies_name text,
  vies_checked_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.organization_billing enable row level security;
revoke all on table public.organization_billing from public, anon, authenticated;
grant select, insert, update, delete on table public.organization_billing to service_role;

create table if not exists public.plan_purchase (
  id bigint generated always as identity primary key,
  organization_id integer not null
    references public.organization(id) on delete cascade,
  plan_id integer not null references public.plan(id),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'canceled')),
  provider text not null,
  provider_ref text,
  requested_by uuid,
  billing jsonb not null default '{}'::jsonb,
  tax_treatment text not null
    check (tax_treatment in ('pt_vat', 'eu_reverse_charge', 'outside_eu')),
  currency text not null default 'EUR',
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);

comment on table public.plan_purchase is
  'Compras de planos pela loja. provider_ref = id do pagamento no fornecedor (ex.: sessão do Stripe Checkout).';
comment on column public.plan_purchase.tax_treatment is
  'Regime de IVA: pt_vat (IVA PT), eu_reverse_charge (autoliquidação, empresa UE com NIF no VIES), outside_eu (fora da UE).';

create unique index if not exists plan_purchase_provider_ref_key
  on public.plan_purchase (provider, provider_ref)
  where provider_ref is not null;

create index if not exists plan_purchase_org_created_idx
  on public.plan_purchase (organization_id, created_at desc);

alter table public.plan_purchase enable row level security;
revoke all on table public.plan_purchase from public, anon, authenticated;
grant select, insert, update, delete on table public.plan_purchase to service_role;
