import { addMonths, isFreeMonth, monthCount } from "@/lib/platform/serviceCosts";

/* Quantos meses se podem escolher, a contar do atual para trás. */
export const MONTHS_BACK = 24;

/* Moedas das faturas que não vêm em euros. */
const CURRENCIES = ["USD", "GBP"];

const intlLocale = (locale) => (locale === "en" ? "en-GB" : "pt-PT");

/* Os meses do seletor, do mais recente para o mais antigo. */
export function monthOptions(latest) {
  return Array.from({ length: MONTHS_BACK }, (_, index) => addMonths(latest, -index));
}

/* "2026-12" → "dezembro de 2026" */
export function formatMonth(month, locale) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

export function formatMoney(cents, locale, currency = "EUR") {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency,
    useGrouping: "always",
  }).format(cents / 100);
}

/* Eixo do gráfico: «50 €», sem casas decimais quando não fazem falta. */
export function formatAxis(cents, locale) {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
    useGrouping: "always",
  }).format(cents / 100);
}

/* 0.253 → «25,3%»; `signed` mostra também o «+». */
export function formatPercent(ratio, locale, signed = false) {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(ratio);
}

/* "2026-12" → "dez" */
export function shortMonth(month, locale) {
  return new Intl.DateTimeFormat(intlLocale(locale), { month: "short", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00Z`))
    .slice(0, 3);
}

export function formatDateTime(iso, locale) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Lisbon",
  }).format(new Date(iso));
}

/* 2345 → «23,45», como a pessoa o escreve. */
function amountText(cents, locale) {
  if (cents === null || cents === undefined) return "";
  const text = (cents / 100).toFixed(2);
  return locale === "en" ? text : text.replace(".", ",");
}

export function currencyOptions(current) {
  return current && !CURRENCIES.includes(current) ? [...CURRENCIES, current] : CURRENCIES;
}

/* Campos do formulário do valor; sem valor ainda, começa como fatura. */
export function costDraft(cost, locale) {
  return {
    amount: amountText(cost?.amountCents, locale),
    source: cost?.source ?? "invoice",
    originalAmount: amountText(cost?.originalAmountCents, locale),
    originalCurrency: cost?.originalCurrency ?? CURRENCIES[0],
    note: cost?.note ?? "",
  };
}

/* A moeda só conta quando há um valor original. */
export function costBody(draft) {
  const original = draft.originalAmount.trim();
  return {
    amount: draft.amount,
    source: draft.source,
    originalAmount: original || null,
    originalCurrency: original ? draft.originalCurrency : null,
    note: draft.note,
  };
}

export const SERVICE_FIELDS = ["name", "purpose", "planName", "ownerName", "panelUrl", "notes"];

/* `month`: o mês sugerido quando se marca o serviço como gratuito. */
export function serviceDraft(service, month) {
  return {
    ...Object.fromEntries(SERVICE_FIELDS.map((field) => [field, service?.[field] ?? ""])),
    isFree: Boolean(service?.freeFrom),
    freeFrom: service?.freeFrom ?? month,
    paidFrom: service?.paidFrom ?? "",
  };
}

/* O mês em que passou a pago só vale se for depois do início do gratuito. */
export function draftPaidFrom({ freeFrom, paidFrom }) {
  return paidFrom > freeFrom ? paidFrom : "";
}

export function serviceBody({ isFree, freeFrom, ...draft }) {
  return {
    ...draft,
    freeFrom: isFree ? freeFrom : null,
    paidFrom: (isFree && draftPaidFrom({ ...draft, freeFrom })) || null,
  };
}

/* Meses para «Gratuito desde», com o que já lá está se for mais antigo. */
export function freeFromOptions(latest, current) {
  const options = monthOptions(latest);
  return options.includes(current) ? options : [...options, current];
}

/* Meses para «Passou a pago em»: do seguinte ao início até ao próximo mês. */
export function paidFromOptions(latest, { freeFrom, paidFrom }) {
  const last = [addMonths(latest, 1), paidFrom].sort().at(-1);
  const count = Math.max(monthCount(freeFrom, last) - 1, 0);
  return Array.from({ length: count }, (_, index) => addMonths(last, -index));
}

export function sameDraft(a, b) {
  return Object.keys(a).every((key) => a[key] === b[key]);
}

/*
 * O que mostrar num mês: os serviços ativos e os inativos que tiveram custo
 * nesse mês. Os outros inativos ficam à parte. `missing` são os ativos por
 * registar; um mês em plano gratuito não tem nada por registar.
 */
export function splitServices(services, costs, month) {
  const shown = services.filter((service) => service.isActive || costs[service.id]);
  return {
    shown,
    inactive: services.filter((service) => !shown.includes(service)),
    missing: shown.filter((service) => !costs[service.id] && !isFreeMonth(service, month)).length,
  };
}
