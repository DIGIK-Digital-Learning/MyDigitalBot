-- #248 parte 2: aviso «A tua Demo acaba a …» ao dono, uma vez por fim de Demo.
--
-- Guarda o fim da Demo para o qual já se enviou o aviso. Se a Demo for
-- prolongada (+7 dias na Administração) ou mudar de plano, o fim muda e o
-- aviso volta a poder sair para o fim novo. Aditiva: não mexe em mais nada.

alter table public.organization
  add column if not exists demo_end_notice_for timestamptz;

comment on column public.organization.demo_end_notice_for is
  'Fim da Demo para o qual já foi enviado o aviso «A tua Demo acaba a …» (#248).';
