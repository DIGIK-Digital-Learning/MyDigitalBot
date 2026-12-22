/* Pedidos da página de multimédia (e da janela «Da multimédia» do envio). */

export async function fetchMedia(orgId) {
  const res = await fetch(`/api/media?orgId=${orgId}`, {
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load media.");
  }

  return Array.isArray(data?.items) ? data.items : [];
}

/* Devolve `{ ok, status }`: 409 quer dizer que o ficheiro está em uso. */
export async function deleteMedia({ orgId, bucket, path }) {
  const res = await fetch("/api/media", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId, bucket, path }),
  });

  return { ok: res.ok, status: res.status };
}
