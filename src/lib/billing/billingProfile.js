import {
  isEuCountry,
  isKnownCountry,
  postalCodeRequired,
  viesCountryCode,
} from "@/lib/billing/countries";

/*
 * Dados de faturação pedidos no «Ativar plano» (o NIF e a morada só se pedem
 * ao pagar, decidido a 15/12). Vende-se só a empresas, de todos os países,
 * em euros (decidido a 18/12). Valida e normaliza; devolve { profile } ou
 * { errors: { campo: código } }.
 *
 * O número fiscal:
 *   Portugal: NIF obrigatório, 9 dígitos com dígito de controlo.
 *   Outro país da UE: NIF europeu obrigatório (validado depois no VIES),
 *     guardado com o prefixo do país (ex.: ESB12345678).
 *   Fora da UE: opcional.
 */

const MAX = {
  company_name: 160,
  vat_number: 20,
  address: 240,
  postal_code: 20,
  city: 80,
  region: 80,
};

/* NIF português: 9 dígitos com dígito de controlo (módulo 11). */
export function isValidPortugueseNif(value) {
  const nif = String(value || "").replace(/\s+/g, "");
  if (!/^[0-9]{9}$/.test(nif)) return false;
  if (
    !"1235689".includes(nif[0]) &&
    !["45", "70", "71", "72", "74", "75", "77", "79", "90", "91", "98", "99"].includes(nif.slice(0, 2))
  ) {
    return false;
  }
  const sum = [...nif.slice(0, 8)].reduce((acc, d, i) => acc + Number(d) * (9 - i), 0);
  const rest = sum % 11;
  const check = rest < 2 ? 0 : 11 - rest;
  return check === Number(nif[8]);
}

function clean(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

/*
 * NIF europeu: tira espaços, pontos e hífenes, e põe o prefixo do país
 * (a Grécia usa «EL»). Devolve null se não tiver o formato certo.
 */
export function normalizeEuVatNumber(country, value) {
  const prefix = viesCountryCode(country);
  let vat = String(value || "").toUpperCase().replace(/[\s.\-]/g, "");
  if (vat.startsWith(prefix)) vat = vat.slice(prefix.length);
  else if (country === "GR" && vat.startsWith("GR")) vat = vat.slice(2);
  if (!/^[0-9A-Z+*]{2,12}$/.test(vat)) return null;
  return `${prefix}${vat}`;
}

export function validateBillingProfile(input = {}) {
  const errors = {};
  const country = clean(input.country).toUpperCase();
  const profile = {
    company_name: clean(input.company_name ?? input.companyName),
    vat_number: clean(input.vat_number ?? input.vatNumber).toUpperCase() || null,
    address: clean(input.address),
    postal_code: clean(input.postal_code ?? input.postalCode).toUpperCase(),
    city: clean(input.city),
    region: clean(input.region) || null,
    country,
  };

  for (const field of ["company_name", "address", "city"]) {
    if (!profile[field]) errors[field] = "required";
    else if (profile[field].length > MAX[field]) errors[field] = "tooLong";
  }

  if (!isKnownCountry(country)) {
    errors.country = "required";
    return { errors };
  }

  if (!profile.postal_code) {
    if (postalCodeRequired(country)) errors.postal_code = "required";
  } else if (profile.postal_code.length > MAX.postal_code) {
    errors.postal_code = "tooLong";
  } else if (country === "PT" && !/^[0-9]{4}-[0-9]{3}$/.test(profile.postal_code)) {
    errors.postal_code = "invalid";
  }

  if (profile.region && profile.region.length > MAX.region) errors.region = "tooLong";

  if (country === "PT") {
    const nif = (profile.vat_number || "").replace(/[\s.\-]/g, "").replace(/^PT/, "");
    if (!nif) errors.vat_number = "required";
    else if (!isValidPortugueseNif(nif)) errors.vat_number = "invalid";
    else profile.vat_number = nif;
  } else if (isEuCountry(country)) {
    if (!profile.vat_number) errors.vat_number = "required";
    else {
      const normalized = normalizeEuVatNumber(country, profile.vat_number);
      if (!normalized) errors.vat_number = "invalid";
      else profile.vat_number = normalized;
    }
  } else if (profile.vat_number && profile.vat_number.length > MAX.vat_number) {
    errors.vat_number = "tooLong";
  }

  if (!profile.postal_code) profile.postal_code = null;

  return Object.keys(errors).length ? { errors } : { profile };
}

/*
 * O regime de IVA de uma compra (só empresas; confirmar com a contabilidade):
 *   "pt_vat": empresa em Portugal → IVA português;
 *   "eu_reverse_charge": empresa noutro país da UE com NIF válido no VIES →
 *     autoliquidação (fatura sem IVA);
 *   "outside_eu": empresa fora da UE → sem IVA português.
 * O fornecedor de pagamento (Stripe) e a faturação (Ifthenpay) usam isto.
 */
export function taxTreatment(profile) {
  if (profile.country === "PT") return "pt_vat";
  if (isEuCountry(profile.country)) return "eu_reverse_charge";
  return "outside_eu";
}
