import { isValidPortugueseNif } from "@/lib/billing/billingProfile";

/*
 * Resposta para a Gestix: os dados de faturação de um comprador, procurado
 * pelo email do pagamento no Stripe. Segue o mesmo contrato do serviço da
 * DIGIK Academy (GESTIX_API.md, 04/12/2026), para a Gestix usar a mesma
 * integração:
 *   { encontrado, nif, nif_valido_pt, nome, morada, codigo_postal,
 *     localidade, pais }
 * e acrescenta o que uma empresa estrangeira precisa na fatura:
 *   regime_iva      pt_vat | eu_reverse_charge | outside_eu
 *   iva_taxa        23 em pt_vat; 0 nos outros
 *   nome_vies       o nome que o VIES devolveu (só UE)
 * Código puro.
 */

const VAT_RATE = { pt_vat: 23, eu_reverse_charge: 0, outside_eu: 0 };

function clean(value) {
  if (value == null) return null;
  const text = String(value).trim();
  return text || null;
}

export function gestixBuyerView(billing, taxTreatment) {
  if (!billing) return { encontrado: false };

  const country = clean(billing.country)?.toUpperCase() ?? null;
  const rawNif = clean(billing.vat_number);
  const ptNif = country === "PT" && rawNif ? rawNif.replace(/^PT/i, "") : null;
  const nifValidoPt = Boolean(ptNif && isValidPortugueseNif(ptNif));

  return {
    encontrado: true,
    nif: nifValidoPt ? ptNif : rawNif,
    nif_valido_pt: nifValidoPt,
    nome: clean(billing.company_name),
    morada: clean(billing.address),
    codigo_postal: clean(billing.postal_code),
    localidade: clean(billing.city),
    pais: country,
    regime_iva: taxTreatment ?? null,
    iva_taxa: taxTreatment in VAT_RATE ? VAT_RATE[taxTreatment] : null,
    nome_vies: clean(billing.vies_name),
  };
}

/* O email do pedido: devolve-o normalizado, ou null se não for válido. */
export function normalizeBuyerEmail(value) {
  const email = String(value ?? "").trim().toLowerCase();
  if (email.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
