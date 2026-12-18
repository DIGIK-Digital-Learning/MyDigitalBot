import "server-only";

import { viesCountryCode } from "@/lib/billing/countries";

/*
 * Confirma um NIF europeu no VIES, o serviço oficial da Comissão Europeia.
 * Só para empresas noutro país da UE (autoliquidação do IVA).
 *
 * Devolve:
 *   { valid: true, name }  o número existe (name: o nome registado, se o país o der);
 *   { valid: false }       o número não existe;
 *   { unavailable: true }  o VIES ou o serviço do país não respondeu: tentar mais tarde.
 */
const VIES_URL =
  "https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number";

export async function checkEuVatNumber(country, vatNumber, { fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const countryCode = viesCountryCode(country);
  const number = String(vatNumber || "").replace(new RegExp(`^${countryCode}`), "");

  let response;
  try {
    response = await fetchImpl(VIES_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ countryCode, vatNumber: number }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    console.warn("[VIES] request failed", { country: countryCode, error: error?.message });
    return { unavailable: true };
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    console.warn("[VIES] bad response", { country: countryCode, status: response.status });
    return { unavailable: true };
  }

  /* Com o serviço do país em baixo, o VIES responde valid:false com um userError. */
  if (data.userError && data.userError !== "VALID" && data.userError !== "INVALID") {
    console.warn("[VIES] unavailable", { country: countryCode, userError: data.userError });
    return { unavailable: true };
  }

  if (data.valid !== true) return { valid: false };
  const name = typeof data.name === "string" && data.name !== "---" ? data.name.trim() : null;
  return { valid: true, name: name || null };
}
