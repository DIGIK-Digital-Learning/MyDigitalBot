-- Serviços e custos (#362): serviços em plano gratuito.
--
-- free_from: o primeiro mês gratuito. paid_from: o primeiro mês pago; null
-- enquanto for gratuito. Os meses entre os dois não têm valor por registar.
-- Um valor registado num mês gratuito (um extra, por exemplo) conta na mesma.
--
-- Aditiva: só junta colunas. Corre depois de 20261230120000_platform_services.

alter table public.platform_service
  add column if not exists free_from date,
  add column if not exists paid_from date;

alter table public.platform_service
  drop constraint if exists platform_service_free_period;
alter table public.platform_service
  add constraint platform_service_free_period check (
    (free_from is null or extract(day from free_from) = 1)
    and (
      paid_from is null
      or (free_from is not null and paid_from > free_from
          and extract(day from paid_from) = 1)
    )
  );

comment on column public.platform_service.free_from is
  'Primeiro mês em plano gratuito (dia 1).';
comment on column public.platform_service.paid_from is
  'Primeiro mês pago depois do gratuito (dia 1); null = continua gratuito.';

-- Estes três estão no plano gratuito (confirmado a 30/12/2026). Só muda os que
-- ninguém editou, para repetir a migração não desfazer o que se escreveu.
update public.platform_service
   set free_from = date '2026-12-01'
 where lower(btrim(name)) in ('supabase', 'vercel', 'github')
   and free_from is null
   and updated_by is null;
