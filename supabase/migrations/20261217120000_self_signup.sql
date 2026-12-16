-- #246: registo de empresas pelo site (/signup).
--
-- 1. Limite de tentativas também para o registo (ação 'signup'), com as
--    mesmas regras do login: 5 por email e 20 por IP em 15 minutos.
-- 2. Organização criada pelo próprio cliente: guarda o domínio do email de
--    empresa (um domínio = uma organização) e não deixa a mesma conta criar
--    duas organizações (dois pedidos ao mesmo tempo, por exemplo).
-- 3. signup_domain_taken: o domínio já tem organização? Vê o domínio guardado
--    e os emails dos donos e dos membros das organizações que já existem.
--
-- Migração aditiva: pode correr na base partilhada antes do código novo.
-- Pode correr mais de uma vez.

-- 1. Limite de tentativas -------------------------------------------------

alter table public.auth_attempt_bucket
  drop constraint if exists auth_attempt_bucket_action_check;
alter table public.auth_attempt_bucket
  add constraint auth_attempt_bucket_action_check
  check (action in ('login', 'reset', 'signup'));

create or replace function public.consume_auth_attempt(
  p_action text,
  p_email_hash text,
  p_ip_hash text
)
returns boolean
language plpgsql
security invoker
volatile
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_allowed boolean;
begin
  if current_user <> 'service_role' then
    raise exception using errcode = '42501', message = 'auth rate limit is restricted to service_role';
  end if;

  if p_action not in ('login', 'reset', 'signup')
     or p_email_hash !~ '^[0-9a-f]{64}$'
     or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'invalid auth rate limit parameters';
  end if;

  with consumed as (
    insert into public.auth_attempt_bucket as bucket (
      action,
      identity_type,
      identity_hash,
      window_started_at,
      attempt_count,
      updated_at
    ) values
      (p_action, 'email', p_email_hash, v_now, 1, v_now),
      (p_action, 'ip', p_ip_hash, v_now, 1, v_now)
    on conflict (action, identity_type, identity_hash) do update
    set
      window_started_at = case
        when bucket.window_started_at <= v_now - interval '15 minutes' then v_now
        else bucket.window_started_at
      end,
      attempt_count = case
        when bucket.window_started_at <= v_now - interval '15 minutes' then 1
        else pg_catalog.least(bucket.attempt_count + 1, 1000000)
      end,
      updated_at = v_now
    returning identity_type, attempt_count
  )
  -- 5 por email; 20 por IP, que pode ser partilhado por um escritório.
  select pg_catalog.bool_and(
    attempt_count <= case identity_type when 'ip' then 20 else 5 end
  )
  into v_allowed
  from consumed;

  return coalesce(v_allowed, false);
end;
$$;

revoke all on function public.consume_auth_attempt(text, text, text)
  from public, anon, authenticated;
grant execute on function public.consume_auth_attempt(text, text, text)
  to service_role;

-- 2. Organização criada pelo registo --------------------------------------

alter table public.organization
  add column if not exists self_signup boolean not null default false,
  add column if not exists signup_domain text;

comment on column public.organization.self_signup is
  'Criada pelo próprio cliente em /signup (#246).';
comment on column public.organization.signup_domain is
  'Domínio do email de empresa de quem a registou (#246). Vazio para emails pessoais.';

create unique index if not exists organization_signup_domain_unique
  on public.organization (lower(signup_domain))
  where signup_domain is not null;

create unique index if not exists organization_self_signup_owner_unique
  on public.organization (owner_user_id)
  where self_signup;

-- 3. O domínio já tem organização? -----------------------------------------

create or replace function public.signup_domain_taken(p_domain text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization o
    where lower(o.signup_domain) = lower(p_domain)
  )
  or exists (
    select 1
    from public.organization o
    join auth.users u on u.id = o.owner_user_id
    where lower(split_part(u.email, '@', 2)) = lower(p_domain)
  )
  or exists (
    select 1
    from public.organization_member m
    join auth.users u on u.id = m.auth_user_id
    where lower(split_part(u.email, '@', 2)) = lower(p_domain)
  );
$$;

revoke all on function public.signup_domain_taken(text)
  from public, anon, authenticated;
grant execute on function public.signup_domain_taken(text)
  to service_role;
