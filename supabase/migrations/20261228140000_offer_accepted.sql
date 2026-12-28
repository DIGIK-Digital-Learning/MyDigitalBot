-- Planos à medida (#333, parte 1): o cliente aceita a proposta na app.
--
-- Aceitar não muda o plano nem os limites: avisa a DIGIK, que trata do
-- pagamento. O estado continua «sent» até a proposta ser paga.
-- Aditiva: não muda nada do que já existe.

alter table public.organization_offer
  add column if not exists accepted_at timestamptz,
  add column if not exists accepted_by uuid;

comment on column public.organization_offer.accepted_at is
  'Quando um Administrador do cliente aceitou a proposta (#333). Vazio = por aceitar.';
