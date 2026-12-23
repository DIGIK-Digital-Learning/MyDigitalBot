/*
 * Planos «sob consulta» (decidido a 23/12): não têm preço base, porque o valor
 * depende do que o cliente pede. O site e a Administração mostram «Preço sob
 * consulta» e o cliente fala com a DIGIK. Identificados pelo id público (slug).
 */
const QUOTE_PLAN_SLUGS = new Set(["enterprise"]);

export function isQuotePlan(slug) {
  return QUOTE_PLAN_SLUGS.has(slug);
}
