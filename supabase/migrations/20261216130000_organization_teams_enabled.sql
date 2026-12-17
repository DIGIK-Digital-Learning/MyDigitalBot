-- #301: organizações sem Teams disponível.
--
-- O bot do Teams só funciona no tenant da DIGIK. Uma empresa que se regista
-- sozinha pelo site não tem Teams até a DIGIK o ligar na Administração.
--
-- teams_enabled = true  → a app envia por Teams (como até aqui);
-- teams_enabled = false → «à espera de ligação»: a app não envia por Teams.
--
-- As organizações que já existem ficam todas com o Teams ligado, para nada
-- mudar para elas. As novas começam sem Teams.
--
-- Migração aditiva: pode correr na base partilhada antes do código novo.
-- Pode correr mais de uma vez.

alter table public.organization
  add column if not exists teams_enabled boolean;

update public.organization
  set teams_enabled = true
  where teams_enabled is null;

alter table public.organization
  alter column teams_enabled set default false,
  alter column teams_enabled set not null;

comment on column public.organization.teams_enabled is
  'Teams disponível para esta organização (#301). Liga-se na Administração; as novas começam sem Teams.';
