import { isStoreEnabled } from "@/lib/billing/storeEnabled";

/*
 * Para onde vão os botões «Ativar plano» e «Atualizar plano» da app (faixa da
 * Demo e avisos de limite). Com a loja ligada, para Definições → Plano e
 * pagamento. Sem a loja, um email para a DIGIK: a página de preços do site
 * pode estar na «Em construção».
 */
export const PLAN_PAGE_PATH = "/settings/plan";
export const SALES_EMAIL = "geral@digik.pt";

export function activatePlanTarget(storeEnabled = isStoreEnabled()) {
  if (storeEnabled) return { href: PLAN_PAGE_PATH, external: false };

  const subject = encodeURIComponent("Ativar um plano do MyDigitalBot");
  return { href: `mailto:${SALES_EMAIL}?subject=${subject}`, external: true };
}
