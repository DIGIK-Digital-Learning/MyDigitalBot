/* Ajudas partilhadas pelas páginas de grupos do Teams (#165). */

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

  return d.toLocaleString(dateLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* O Teams chama "channel" a um canal de equipa; o resto é chat de grupo. */
export function groupTypeKey(conversationType) {
  return conversationType === "channel" ? "channel" : "groupChat";
}

/* Endereço do detalhe de um grupo (a linha e o nome abrem o mesmo). */
export function groupDetailHref(item) {
  return (
    `/teams-groups/detail?` + new URLSearchParams({ groupId: String(item.id) })
  );
}
