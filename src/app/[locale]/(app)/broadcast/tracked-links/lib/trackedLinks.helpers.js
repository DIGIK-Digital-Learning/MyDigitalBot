/* Regras puras dos links rastreados. */

import { dateLocale } from "@/i18n/dateLocale";

export function formatDate(value, locale) {
  if (!value) return "-";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleDateString(dateLocale(locale));
}

export function formatDateTime(value, locale) {
  if (!value) return "-";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleString(dateLocale(locale));
}

export function personLine(item, fallback) {
  return item.name || item.email || item.phoneNumber || fallback;
}

/* Pesquisa por nome, chave, destino ou canal dos envios. */
export function filterSentLinks(sentLinks, { q, showDeleted }) {
  const term = q.trim().toLowerCase();

  return sentLinks.filter((link) => {
    if (!showDeleted && link.deleted) return false;
    if (!term) return true;

    return [
      link.label,
      link.key,
      link.destinationUrl,
      ...link.sends.map((s) => s.channel),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(term);
  });
}
