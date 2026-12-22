/* Pedidos das páginas dos links rastreados. */

export async function fetchTrackedLinksOverview(orgId) {
  const res = await fetch(`/api/tracked-links/overview?orgId=${orgId}`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load tracked links.");
  }

  return Array.isArray(data?.links) ? data.links : [];
}

export async function fetchTrackedLinkDetail(orgId, sendGroupId) {
  const query = new URLSearchParams({ orgId: String(orgId), sendGroupId });
  const res = await fetch(`/api/tracked-links/report-detail?${query}`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load tracked link detail.");
  }

  return data;
}

/* Devolve `{ ok, data }`: quem chama decide o aviso pelo `data.code`. */
export async function createTrackedLink({ orgId, label, destinationUrl }) {
  const res = await fetch("/api/tracked-links/library", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId, label, destinationUrl }),
  });
  const data = await res.json().catch(() => ({}));

  return { ok: res.ok, data };
}
