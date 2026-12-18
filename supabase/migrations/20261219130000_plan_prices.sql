-- Loja online: preços na base de dados (L1).
--
-- Os preços deixam de estar escritos no código do site e passam a viver aqui:
-- editam-se na Administração, e o site e a loja leem-nos. Decidido a 18/12:
--   - cada mudança fica no histórico (plan_price), e pode ser agendada para
--     uma data futura (valid_from);
--   - quem já é cliente mantém o preço que pagou (plan_purchase.amount_cents);
--     a atualização anual avisa-se antes.
--
-- 1. plan.slug: o id público do plano, igual ao do site e do HubSpot
--    (free, team, business, organization, enterprise).
--    plan.is_featured: o plano destacado na página de preços.
-- 2. plan_price: o histórico de preços. O preço em vigor de um plano é o de
--    valid_from mais recente que já passou. Em euros, por mês, sem IVA.
-- 3. plan_purchase.amount_cents: o preço cobrado em cada compra.
--
-- Aditiva. Os valores iniciais são os que o site mostrava (provisórios, até à
-- reunião de preços).

alter table public.plan
  add column if not exists slug text,
  add column if not exists is_featured boolean not null default false;

create unique index if not exists plan_slug_key
  on public.plan (slug)
  where slug is not null;

update public.plan set slug = 'free'         where name = 'Demo'       and slug is null;
update public.plan set slug = 'team'         where name = 'Starter'    and slug is null;
update public.plan set slug = 'business'     where name = 'Growth'     and slug is null;
update public.plan set slug = 'organization' where name = 'Pro'        and slug is null;
update public.plan set slug = 'enterprise'   where name = 'Enterprise' and slug is null;
update public.plan set is_featured = true    where name = 'Starter';

create table if not exists public.plan_price (
  id bigint generated always as identity primary key,
  plan_id integer not null references public.plan(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'EUR',
  billing_interval text not null default 'month'
    check (billing_interval in ('month')),
  valid_from timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid,
  note text
);

create index if not exists plan_price_plan_valid_idx
  on public.plan_price (plan_id, valid_from desc);

alter table public.plan_price enable row level security;
revoke all on table public.plan_price from public, anon, authenticated;
grant select, insert, update, delete on table public.plan_price to service_role;

-- Preços iniciais (os do site a 18/12), só se o plano ainda não tiver preço.
insert into public.plan_price (plan_id, amount_cents, valid_from, note)
select p.id, v.amount_cents, '2026-01-01T00:00:00Z', 'Preço inicial (site, 18/12/2026)'
  from (values ('Demo', 0), ('Starter', 29900), ('Growth', 89900),
               ('Pro', 159900), ('Enterprise', 699000)) as v(name, amount_cents)
  join public.plan p on p.name = v.name
 where not exists (select 1 from public.plan_price pp where pp.plan_id = p.id);

alter table public.plan_purchase
  add column if not exists amount_cents integer;

comment on column public.plan_purchase.amount_cents is
  'Preço do plano cobrado nesta compra (EUR, por mês, sem IVA). Quem já é cliente mantém-no.';
