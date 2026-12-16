-- Loja online (#301): uma organização pode existir sem canal de WhatsApp.
--
-- Uma empresa que se regista pelo site (#246) ainda não tem número de
-- WhatsApp: a DIGIK liga-lho depois, na Administração. Até lá a organização
-- fica «à espera de ligação» e a app não tenta enviar nada por WhatsApp.
--
-- O canal continua a ter de ser só de uma organização: o webhook do Bird
-- descobre a organização pelo canal. Até agora isso era verificado só no
-- código; passa a ser garantido pela base de dados.
--
-- Só acrescenta: as organizações que já existem não mudam.
--
-- Executar manualmente no SQL Editor do Supabase. Pode ser corrida mais de
-- uma vez. Antes, confirmar que não há canais repetidos:
--
--   select channel_id, count(*) from public.organization
--   group by channel_id having count(*) > 1;
--
-- Se esta consulta devolver linhas, a migração para sem mudar nada.

alter table public.organization
  alter column channel_id drop not null;

-- Um canal vazio ou só com espaços conta como «sem canal».
update public.organization
set channel_id = null
where channel_id is not null and btrim(channel_id) = '';

do $$
begin
  if exists (
    select 1
    from public.organization
    where channel_id is not null
    group by channel_id
    having count(*) > 1
  ) then
    raise exception
      'Há organizações com o mesmo channel_id. Corrigir antes de criar o índice único.';
  end if;
end $$;

create unique index if not exists organization_channel_id_unique
  on public.organization (channel_id)
  where channel_id is not null;

comment on column public.organization.channel_id is
  'Canal do WhatsApp no Bird. NULL = à espera de ligação (#301): a app não envia por WhatsApp.';
