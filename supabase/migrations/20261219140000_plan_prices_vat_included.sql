-- Loja online: os preços dos planos são COM IVA (decidido a 18/12).
--
-- Só muda as descrições das colunas (não mexe em dados nem em estrutura).
-- plan_price.amount_cents passa a ser o preço com IVA português (23%): o
-- site mostra esse valor e também o valor sem IVA. Os preços iniciais (299 €,
-- 899 €, …) já eram os valores com IVA que o site mostrava.
-- plan_purchase.amount_cents é o total cobrado: com IVA para empresas em
-- Portugal (pt_vat), sem IVA para empresas da UE com NIF no VIES
-- (eu_reverse_charge) e fora da UE (outside_eu). Ver src/lib/billing/vat.js.

comment on column public.plan_price.amount_cents is
  'Preço mensal do plano em cêntimos de euro, COM IVA português (23%). O valor sem IVA calcula-se (src/lib/billing/vat.js).';

comment on column public.plan_purchase.amount_cents is
  'Total cobrado nesta compra (EUR, por mês): com IVA se tax_treatment = pt_vat, sem IVA nos outros casos. Quem já é cliente mantém-no.';
