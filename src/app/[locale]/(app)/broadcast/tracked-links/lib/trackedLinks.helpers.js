/* Regras puras dos links rastreados. */

export function formatDate(value) {
  if (!value) return "-";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleDateString();
}

export function formatDateTime(value) {
  if (!value) return "-";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleString();
}

export function personLine(item) {
  return item.name || item.email || item.phoneNumber || "Unknown recipient";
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
