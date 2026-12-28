-- Planos à medida (#332): a proposta que a DIGIK faz a um cliente.
--
-- Guarda o plano de partida, os limites combinados e o preço por mês COM IVA
-- (como plan_price). `limits` usa os nomes da app ({"users": 50, …}); um
-- limite a null fica igual ao do plano. Criar uma proposta não muda os
-- limites do cliente: isso só acontece quando for paga (#333).
--
-- Estados: draft (rascunho), sent (enviada), paid (paga), canceled
-- (cancelada). «Expirada» não se grava: é uma enviada com expires_at passado.
-- Só o servidor lê e escreve. Aditiva: não muda nada do que já existe.

create table if not exists public.organization_offer (
  id bigint generated always as identity primary key,
  organization_id integer not null
    references public.organization(id) on delete cascade,
  plan_id integer not null references public.plan(id),
  name text not null check (char_length(name) between 1 and 80),
  limits jsonb not null default '{}'::jsonb,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'EUR',
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'paid', 'canceled')),
  sent_at timestamptz,
  expires_at timestamptz,
  paid_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_offer_sent_has_expiry
    check (status <> 'sent' or (sent_at is not null and expires_at is not null))
);

comment on table public.organization_offer is
  'Propostas de planos à medida (#332). Uma por organização em aberto (rascunho ou enviada).';
comment on column public.organization_offer.amount_cents is
  'Preço mensal da proposta, em cêntimos, COM IVA português (23%).';

-- Uma proposta em aberto por organização: o cliente nunca vê duas.
create unique index if not exists organization_offer_open_key
  on public.organization_offer (organization_id)
  where status in ('draft', 'sent');

create index if not exists organization_offer_org_idx
  on public.organization_offer (organization_id, id desc);

alter table public.organization_offer enable row level security;
revoke all on table public.organization_offer from public, anon, authenticated;
grant select, insert, update, delete on table public.organization_offer to service_role;
