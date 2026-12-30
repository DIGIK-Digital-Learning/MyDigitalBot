/*
 * Serviços e custos (#361): regras que o ecrã e o servidor partilham.
 * Os valores são em euros SEM IVA, um por serviço e por mês («2026-12»).
 */

export const COST_SOURCES = ["invoice", "estimate"];

/* Evita um zero a mais: nenhum serviço custa 1 000 000 € num mês. */
export const MAX_COST_CENTS = 100_000_000;

/* O máximo de meses que se pede de uma vez (2 anos). */
export const MAX_MONTH_RANGE = 24;

const MONTH_RE = /^(20\d{2})-(0[1-9]|1[0-2])$/;

export function isMonth(value) {
  return typeof value === "string" && MONTH_RE.test(value);
}

/* O mês em que estamos em Portugal, onde se registam as faturas. */
export function currentMonth(now = new Date()) {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" }).slice(0, 7);
}

/* addMonths("2026-01", -1) → "2025-12" */
export function addMonths(month, count) {
  const [year, number] = month.split("-").map(Number);
  const total = year * 12 + (number - 1) + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/* Mês em plano gratuito (#362): de `freeFrom` até ao mês antes de `paidFrom`. */
export function isFreeMonth(service, month) {
  if (!service.freeFrom || month < service.freeFrom) return false;
  return !service.paidFrom || month < service.paidFrom;
}

/* Quantos meses vão de um ao outro, a contar com os dois. */
export function monthCount(from, to) {
  const index = (month) => {
    const [year, number] = month.split("-").map(Number);
    return year * 12 + number;
  };
  return index(to) - index(from) + 1;
}
