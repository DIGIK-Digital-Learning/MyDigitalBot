-- Espaço dos ficheiros: 100 MB por organização, igual para todas.
--
-- Contam as imagens, os PDF e os vídeos das mensagens
-- (broadcasts/<organização>/…, no broadcast-media e no images antigo). Os
-- logótipos e os documentos dos assistentes não contam.
--
-- O limite só recusa ficheiros novos: as mensagens já feitas continuam a sair.
-- Correr no SQL Editor do Supabase ANTES do deploy. Pode repetir-se.

-- O limite está só aqui. Para o mudar, basta voltar a criar esta função.
create or replace function public.broadcast_media_limit_bytes()
returns bigint
language sql
immutable
set search_path = ''
as $$ select (100 * 1024 * 1024)::bigint $$;

create or replace function public.broadcast_media_used_bytes(p_org_id bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint
    from storage.objects o
   where o.bucket_id in ('broadcast-media', 'images')
     and o.name like 'broadcasts/' || p_org_id::text || '/%';
$$;

-- Espaço usado e limite, para a aplicação mostrar.
create or replace function public.broadcast_media_usage(p_org_id bigint)
returns table (used_bytes bigint, limit_bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select public.broadcast_media_used_bytes(p_org_id),
         public.broadcast_media_limit_bytes();
$$;

-- O ficheiro novo cabe? O Storage diz o tamanho em contentLength antes de o
-- guardar. Sem tamanho conhecido, só passa se ainda houver espaço livre.
-- Quem não pertence à organização recebe sempre «não».
create or replace function public.broadcast_media_has_room(org_folder text, file_metadata jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not public.storage_org_owned_by_user(org_folder) then false
    else public.broadcast_media_used_bytes(org_folder::bigint)
         + case
             when file_metadata->>'contentLength' ~ '^[0-9]{1,15}$'
               then greatest((file_metadata->>'contentLength')::bigint, 1)
             else 1
           end
         <= public.broadcast_media_limit_bytes()
  end;
$$;

-- Um ficheiro tirado da mensagem antes do envio pode ser eliminado logo, se
-- foi esta pessoa que o carregou nas últimas 24 horas e se nenhuma mensagem,
-- enviada ou por enviar, o usa.
create or replace function public.broadcast_media_releasable(
  p_org_id bigint, p_path text, p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from storage.objects o
     where o.bucket_id = 'broadcast-media'
       and o.name = p_path
       and o.name like 'broadcasts/' || p_org_id::text || '/%'
       and o.owner_id = p_user_id::text
       and o.created_at > now() - interval '24 hours'
  )
  and not exists (
    select 1 from public.message m
     where m.created_at > (now() at time zone 'utc') - interval '25 hours'
       and position(p_path in m.content) > 0
  )
  and not exists (
    select 1 from public.scheduled_broadcast s
     where s.organization_id = p_org_id and position(p_path in s.payload::text) > 0
  )
  and not exists (
    select 1 from public.message_chain_step c
     where position(p_path in c.payload::text) > 0
  )
  and not exists (
    select 1 from public.pending_outreach p
     where p.org_id = p_org_id and position(p_path in p.payload::text) > 0
  );
$$;

revoke all on function public.broadcast_media_limit_bytes() from public, anon, authenticated;
revoke all on function public.broadcast_media_used_bytes(bigint) from public, anon, authenticated;
revoke all on function public.broadcast_media_usage(bigint) from public, anon, authenticated;
revoke all on function public.broadcast_media_has_room(text, jsonb) from public, anon, authenticated;
revoke all on function public.broadcast_media_releasable(bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.broadcast_media_usage(bigint) to service_role;
grant execute on function public.broadcast_media_releasable(bigint, text, uuid) to service_role;
grant execute on function public.broadcast_media_has_room(text, jsonb) to authenticated;

-- Restritiva: junta-se às regras que já existem (quem pode carregar e onde),
-- sem as substituir. Os outros ficheiros não são afetados.
drop policy if exists broadcast_media_space_limit on storage.objects;
create policy broadcast_media_space_limit on storage.objects
as restrictive
for insert to authenticated
with check (
  case
    when bucket_id in ('broadcast-media', 'images')
         and (storage.foldername(name))[1] = 'broadcasts'
      then public.broadcast_media_has_room((storage.foldername(name))[2], metadata)
    else true
  end
);
