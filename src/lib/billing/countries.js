/*
 * Países da faturação (loja online): vende-se a empresas de todos os países
 * (decidido a 18/12). Códigos ISO 3166-1 alfa-2; o nome mostra-se na língua
 * da página com Intl.DisplayNames.
 */
export const COUNTRY_CODES = Object.freeze([
  "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU",
  "AW", "AX", "AZ", "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL",
  "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ", "CA", "CC",
  "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CU", "CV",
  "CW", "CX", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE", "EG",
  "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FM", "FO", "FR", "GA", "GB", "GD",
  "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT",
  "GU", "GW", "GY", "HK", "HM", "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM",
  "IN", "IO", "IQ", "IR", "IS", "IT", "JE", "JM", "JO", "JP", "KE", "KG", "KH",
  "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK",
  "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MH",
  "MK", "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW",
  "MX", "MY", "MZ", "NA", "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR",
  "NU", "NZ", "OM", "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR",
  "PS", "PT", "PW", "PY", "QA", "RE", "RO", "RS", "RU", "RW", "SA", "SB", "SC",
  "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS",
  "ST", "SV", "SX", "SY", "SZ", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL",
  "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "UM", "US", "UY",
  "UZ", "VA", "VC", "VE", "VG", "VI", "VN", "VU", "WF", "WS", "XK", "YE", "YT",
  "ZA", "ZM", "ZW",
]);

const COUNTRY_SET = new Set(COUNTRY_CODES);

/* Os 27 países da União Europeia (para o IVA). */
export const EU_COUNTRIES = Object.freeze(new Set([
  "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR",
  "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI",
  "SK",
]));

export function isKnownCountry(code) {
  return COUNTRY_SET.has(code);
}

export function isEuCountry(code) {
  return EU_COUNTRIES.has(code);
}

/* No VIES, a Grécia usa «EL» e não «GR». */
export function viesCountryCode(code) {
  return code === "GR" ? "EL" : code;
}

/* Países que não usam código postal (o campo fica opcional). */
const NO_POSTAL_CODE = new Set([
  "AE", "AG", "AO", "AW", "BF", "BI", "BJ", "BO", "BS", "BW", "BZ", "CD", "CF",
  "CG", "CI", "CK", "CM", "CW", "DJ", "DM", "ER", "FJ", "GA", "GD", "GH", "GM",
  "GQ", "GY", "HK", "KI", "KM", "KN", "KP", "LY", "ML", "MO", "MR", "MW",
  "NR", "NU", "QA", "RW", "SB", "SC", "SL", "SR", "SS", "ST", "SX", "SY", "TD",
  "TF", "TG", "TK", "TL", "TO", "TV", "UG", "VU", "YE", "ZW",
]);

export function postalCodeRequired(code) {
  return !NO_POSTAL_CODE.has(code);
}

/*
 * Países para a lista da faturação: pelo nome na língua da página, com
 * Portugal primeiro. «pt» sozinho dá os nomes do Brasil («Polônia», «Irã»),
 * por isso pede-se «pt-PT».
 */
export function countryOptions(locale) {
  const nameLocale = locale === "en" ? "en-GB" : "pt-PT";
  let names = null;
  try {
    names = new Intl.DisplayNames([nameLocale], { type: "region" });
  } catch {
    names = null;
  }
  const list = COUNTRY_CODES.map((code) => ({ code, name: names?.of(code) ?? code }));
  const collator = new Intl.Collator(nameLocale);
  return list.sort((a, b) =>
    a.code === "PT" ? -1 : b.code === "PT" ? 1 : collator.compare(a.name, b.name),
  );
}
