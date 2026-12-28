-- #330 (À medida 1): limites próprios por organização.
--
-- Até aqui só o número de utilizadores se podia trocar para uma organização
-- (max_users_override). Esta migração faz o mesmo para mais cinco limites.
--
-- Vazio (null) = vale o limite do plano. Um número = vale esse número, só
-- para esta organização. Para já, todas ficam vazias: nada muda para ninguém.
--
-- Os clientes não as podem mudar: em organization, só a service role tem
-- UPDATE nestas colunas.
--
-- Migração aditiva: pode correr na base partilhada antes do código novo.
-- Pode correr mais de uma vez.

-- 1. As colunas.
alter table public.organization
  add column if not exists max_team_members_override integer
    check (max_team_members_override > 0),
  add column if not exists max_assistants_override integer
    check (max_assistants_override > 0),
  add column if not exists max_automations_override integer
    check (max_automations_override > 0),
  add column if not exists max_daily_messages_per_channel_override integer
    check (max_daily_messages_per_channel_override > 0),
  add column if not exists max_collaborator_weekly_messages_override integer
    check (max_collaborator_weekly_messages_override > 0);

comment on column public.organization.max_team_members_override is
  'Contas na Equipa, só para esta organização (#330). Vazio = limite do plano.';
comment on column public.organization.max_assistants_override is
  'Assistentes, só para esta organização (#330). Vazio = limite do plano.';
comment on column public.organization.max_automations_override is
  'Automações, só para esta organização (#330). Vazio = limite do plano.';
comment on column public.organization.max_daily_messages_per_channel_override is
  'Envios por dia em cada canal, só para esta organização (#330). Vazio = limite do plano.';
comment on column public.organization.max_collaborator_weekly_messages_override is
  'Mensagens por colaborador por semana, só para esta organização (#330). Vazio = limite do plano.';

-- 2. As contas da Equipa contam-se na base de dados: a função passa a usar o
--    limite próprio. O resto da função é igual a 20261125120000_team_members.
create or replace function public.add_org_member_with_limits(
  p_organization_id integer,
  p_auth_user_id uuid,
  p_user_type_id bigint,
  p_invited_by uuid default null
)
returns public.organization_member
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max_users integer;
  v_max_members integer;
  v_members integer;
  v_row public.organization_member;
begin
  select coalesce(o.max_users_override, p.max_users),
         coalesce(o.max_team_members_override, p.max_team_members)
  into v_max_users, v_max_members
  from public.organization o
  left join public.plan p on p.id = o.plan_id
  where o.id = p_organization_id
  for update of o;

  if not found then
    raise exception 'Organization % not found', p_organization_id;
  end if;

  if not exists (
    select 1 from public.user_type t
    where t.id = p_user_type_id
      and (t.is_system or t.organization_id = p_organization_id)
  ) then
    raise exception 'Invalid user type for organization %', p_organization_id;
  end if;

  select count(*)::integer into v_members
  from public.organization_member m
  where m.organization_id = p_organization_id;

  if v_max_members is not null and v_members >= v_max_members then
    raise exception 'Team limit reached for organization %', p_organization_id;
  end if;

  if v_max_users is not null
     and public.org_seat_count(p_organization_id) >= v_max_users then
    raise exception 'User limit reached for organization %', p_organization_id;
  end if;

  insert into public.organization_member (
    organization_id, auth_user_id, user_type_id, invited_by
  )
  values (p_organization_id, p_auth_user_id, p_user_type_id, p_invited_by)
  returning * into v_row;

  return v_row;
end;
$$;

revoke execute on function public.add_org_member_with_limits(integer, uuid, bigint, uuid)
  from public, anon, authenticated;
grant execute on function public.add_org_member_with_limits(integer, uuid, bigint, uuid)
  to service_role;
