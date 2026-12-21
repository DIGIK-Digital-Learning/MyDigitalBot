/*
 * IVA dos preços (decidido a 18/12): os preços dos planos guardam-se e
 * mostram-se COM IVA português (23%). O site mostra os dois valores, com e
 * sem IVA. Quanto se cobra depende do regime de IVA da compra:
 *   - pt_vat (empresa em Portugal): o preço com IVA;
 *   - eu_reverse_charge (empresa noutro país da UE, NIF no VIES) e
 *     outside_eu (fora da UE): o preço sem IVA.
 * Confirmar as regras com a contabilidade. Serve ao servidor e ao browser.
 */

/* Taxa normal de IVA em Portugal continental, em pontos percentuais. */
export const PT_VAT_RATE = 23;

/* Preço sem IVA a partir do preço com IVA (em cêntimos, arredondado). */
export function netFromGross(grossCents) {
  return Math.round((Number(grossCents) * 100) / (100 + PT_VAT_RATE));
}

/**
 * O que se cobra numa compra, a partir do preço com IVA e do regime:
 * { amountCents (total cobrado), netCents (base), vatCents, vatRate }.
 */
export function chargeFor(grossCents, taxTreatment) {
  const gross = Number(grossCents);
  const net = netFromGross(gross);
  if (taxTreatment === "pt_vat") {
    return { amountCents: gross, netCents: net, vatCents: gross - net, vatRate: PT_VAT_RATE };
  }
  return { amountCents: net, netCents: net, vatCents: 0, vatRate: 0 };
}

/* Regime de IVA provável a partir só do país (para mostrar o total antes de pagar). */
export function taxTreatmentForCountry(country, isEuCountry) {
  if (!country || country === "PT") return "pt_vat";
  return isEuCountry(country) ? "eu_reverse_charge" : "outside_eu";
}
