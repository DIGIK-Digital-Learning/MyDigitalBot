/*
 * Dados de faturação pedidos no «Ativar plano» (decidido a 15/12: o NIF e a
 * morada só se pedem ao pagar). Valida e normaliza; devolve { profile } ou
 * { errors: { campo: código } }.
 */

const MAX = { company_name: 160, vat_number: 20, address: 240, postal_code: 20, city: 80 };

/* NIF português: 9 dígitos com dígito de controlo (módulo 11). */
export function isValidPortugueseNif(value) {
  const nif = String(value || "").replace(/\s+/g, "");
  if (!/^[0-9]{9}$/.test(nif)) return false;
  if (!"1235689".includes(nif[0]) && !["45", "70", "71", "72", "74", "75", "77", "79", "90", "91", "98", "99"].includes(nif.slice(0, 2))) {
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

export function validateBillingProfile(input = {}) {
  const errors = {};
  const country = clean(input.country).toUpperCase();
  const profile = {
    company_name: clean(input.company_name ?? input.companyName),
    vat_number: clean(input.vat_number ?? input.vatNumber).replace(/\s+/g, "").toUpperCase() || null,
    address: clean(input.address),
    postal_code: clean(input.postal_code ?? input.postalCode).toUpperCase(),
    city: clean(input.city),
    country,
  };

  for (const field of ["company_name", "address", "postal_code", "city"]) {
    if (!profile[field]) errors[field] = "required";
    else if (profile[field].length > MAX[field]) errors[field] = "tooLong";
  }

  if (!/^[A-Z]{2}$/.test(country)) errors.country = "required";

  if (country === "PT") {
    if (!profile.vat_number) errors.vat_number = "required";
    else if (!isValidPortugueseNif(profile.vat_number.replace(/^PT/, ""))) {
      errors.vat_number = "invalid";
    } else {
      profile.vat_number = profile.vat_number.replace(/^PT/, "");
    }
    if (profile.postal_code && !/^[0-9]{4}-[0-9]{3}$/.test(profile.postal_code)) {
      errors.postal_code = "invalid";
    }
  } else if (profile.vat_number && profile.vat_number.length > MAX.vat_number) {
    errors.vat_number = "tooLong";
  }

  return Object.keys(errors).length ? { errors } : { profile };
}
