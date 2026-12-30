-- Serviços e custos (#361): os serviços que a aplicação usa e quanto custou
-- cada um em cada mês. Só para a equipa DIGIK (Administração).
--
-- 1. platform_service: a lista de serviços.
-- 2. platform_service_cost: um valor por serviço e por mês, em euros SEM IVA.
--    `month` é sempre o dia 1. Um mês sem linha está por registar, o que é
--    diferente de 0 €. O valor e a moeda da fatura original são opcionais.
-- 3. platform_service_cost_change: o registo das alterações (quem, quando, o
--    valor antes e depois). Escreve-se na mesma transação do custo, por
--    set_platform_service_cost(), para nunca ficar um sem o outro.
--
-- Não se guardam aqui chaves, palavras-passe, faturas nem dados de cartão.
-- Só o servidor lê e escreve. Aditiva: não muda nada do que já existe.

create table if not exists public.platform_service (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  purpose text check (char_length(purpose) <= 200),
  plan_name text check (char_length(plan_name) <= 80),
  is_active boolean not null default true,
  owner_name text check (char_length(owner_name) <= 80),
  panel_url text check (char_length(panel_url) <= 300 and panel_url ~ '^https://'),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create unique index if not exists platform_service_name_key
  on public.platform_service (lower(btrim(name)));

-- on delete restrict: um serviço com custos não se apaga, passa a inativo.
create table if not exists public.platform_service_cost (
  service_id bigint not null
    references public.platform_service(id) on delete restrict,
  month date not null check (extract(day from month) = 1),
  amount_cents integer not null check (amount_cents >= 0),
  source text not null check (source in ('invoice', 'estimate')),
  original_amount_cents bigint check (original_amount_cents >= 0),
  original_currency text check (original_currency ~ '^[A-Z]{3}$'),
  note text check (char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (service_id, month),
  constraint platform_service_cost_original_pair
    check ((original_amount_cents is null) = (original_currency is null))
);

comment on column public.platform_service_cost.amount_cents is
  'Valor do mês em cêntimos de euro, SEM IVA.';

create index if not exists platform_service_cost_month_idx
  on public.platform_service_cost (month);

-- old_value / new_value: a linha do custo antes e depois; null = não havia.
create table if not exists public.platform_service_cost_change (
  id bigint generated always as identity primary key,
  service_id bigint not null
    references public.platform_service(id) on delete restrict,
  month date not null,
  old_value jsonb,
  new_value jsonb,
  changed_at timestamptz not null default now(),
  changed_by uuid
);

create index if not exists platform_service_cost_change_idx
  on public.platform_service_cost_change (service_id, month, id desc);

alter table public.platform_service enable row level security;
alter table public.platform_service_cost enable row level security;
alter table public.platform_service_cost_change enable row level security;

revoke all on table public.platform_service from public, anon, authenticated;
revoke all on table public.platform_service_cost from public, anon, authenticated;
revoke all on table public.platform_service_cost_change from public, anon, authenticated;

grant select, insert, update, delete on table public.platform_service to service_role;
grant select, insert, update, delete on table public.platform_service_cost to service_role;
grant select, insert on table public.platform_service_cost_change to service_role;

-- Grava o valor de um mês e o registo da alteração. p_amount_cents a null
-- apaga o valor (o mês volta a «por registar»). Gravar o que já lá está não
-- cria registo. Devolve a linha que ficou, ou null se não ficou nenhuma.
create or replace function public.set_platform_service_cost(
  p_service_id bigint,
  p_month date,
  p_amount_cents integer,
  p_source text default null,
  p_original_amount_cents bigint default null,
  p_original_currency text default null,
  p_note text default null,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  -- Uma alteração de cada vez por serviço, para o «antes» estar certo.
  perform 1 from public.platform_service where id = p_service_id for update;
  if not found then
    raise exception 'SERVICE_NOT_FOUND';
  end if;

  select to_jsonb(c) - 'service_id' - 'month' - 'updated_at' - 'updated_by'
    into v_old
    from public.platform_service_cost c
   where c.service_id = p_service_id and c.month = p_month;

  if p_amount_cents is null then
    delete from public.platform_service_cost
     where service_id = p_service_id and month = p_month;
  else
    v_new := jsonb_build_object(
      'amount_cents', p_amount_cents,
      'source', p_source,
      'original_amount_cents', p_original_amount_cents,
      'original_currency', p_original_currency,
      'note', p_note
    );
    if v_new is distinct from v_old then
      insert into public.platform_service_cost as c
        (service_id, month, amount_cents, source, original_amount_cents,
         original_currency, note, updated_at, updated_by)
      values
        (p_service_id, p_month, p_amount_cents, p_source, p_original_amount_cents,
         p_original_currency, p_note, now(), p_user_id)
      on conflict (service_id, month) do update
        set amount_cents = excluded.amount_cents,
            source = excluded.source,
            original_amount_cents = excluded.original_amount_cents,
            original_currency = excluded.original_currency,
            note = excluded.note,
            updated_at = excluded.updated_at,
            updated_by = excluded.updated_by;
    end if;
  end if;

  if v_new is distinct from v_old then
    insert into public.platform_service_cost_change
      (service_id, month, old_value, new_value, changed_by)
    values (p_service_id, p_month, v_old, v_new, p_user_id);
  end if;

  return (select to_jsonb(c) from public.platform_service_cost c
           where c.service_id = p_service_id and c.month = p_month);
end;
$$;

revoke all on function public.set_platform_service_cost(
  bigint, date, integer, text, bigint, text, text, uuid
) from public, anon, authenticated;
grant execute on function public.set_platform_service_cost(
  bigint, date, integer, text, bigint, text, text, uuid
) to service_role;

-- Lista inicial, sem planos nem valores: isso confirma-se nas contas. Só entra
-- com a tabela vazia, para repetir a migração não trazer de volta um serviço
-- apagado ou com o nome mudado. O Stripe entra inativo: ainda não cobra.
insert into public.platform_service (name, purpose, panel_url, is_active)
select v.name, v.purpose, v.panel_url, v.is_active
  from (values
    ('Supabase', 'Base de dados, contas e ficheiros', 'https://supabase.com/dashboard', true),
    ('Vercel', 'Alojamento da aplicação e do site, e tarefas diárias', 'https://vercel.com/dashboard', true),
    ('Azure', 'Registo do bot do Teams', 'https://portal.azure.com', true),
    ('OpenAI', 'Respostas dos assistentes', 'https://platform.openai.com', true),
    ('Bird', 'Números e envio de mensagens do WhatsApp', 'https://app.bird.com', true),
    ('Meta', 'Mensagens do WhatsApp cobradas pela Meta', 'https://business.facebook.com', true),
    ('Mailjet', 'Emails enviados pela aplicação', 'https://app.mailjet.com', true),
    ('HubSpot', 'Contactos recebidos pelo site', 'https://app.hubspot.com', true),
    ('Cloudflare', 'Proteção do registo contra robôs', 'https://dash.cloudflare.com', true),
    ('GitHub', 'Código da aplicação', 'https://github.com', true),
    ('Stripe', 'Pagamentos da loja', 'https://dashboard.stripe.com', false),
    ('Domínio', 'Endereço do site e da aplicação', null, true)
  ) as v(name, purpose, panel_url, is_active)
 where not exists (select 1 from public.platform_service);
