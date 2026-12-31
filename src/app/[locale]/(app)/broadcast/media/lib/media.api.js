/* Pedidos da página de multimédia (e da janela «Da multimédia» do envio). */

async function requestMedia(orgId) {
  const res = await fetch(`/api/media?orgId=${orgId}`, {
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load media.");
  }

  return data;
}

/* Só os ficheiros (janela «Da multimédia»). */
export async function fetchMedia(orgId) {
  const data = await requestMedia(orgId);

  return Array.isArray(data?.items) ? data.items : [];
}

/* Os ficheiros e o espaço `{ usedBytes, limitBytes }` (página Multimédia). */
export async function fetchMediaLibrary(orgId) {
  const data = await requestMedia(orgId);

  return {
    items: Array.isArray(data?.items) ? data.items : [],
    usage: data?.usage ?? null,
  };
}

/* O espaço, sem a lista; null se não se conseguir saber. */
export async function fetchMediaUsage(orgId) {
  try {
    const res = await fetch(`/api/media/usage?orgId=${orgId}`, { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/*
 * Liberta um ficheiro tirado da mensagem. Se falhar, o ficheiro fica na
 * Multimédia, onde se pode eliminar: não vale a pena interromper quem escreve.
 */
export async function releaseMedia({ orgId, path }) {
  try {
    await fetch("/api/media/release", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId, path }),
    });
  } catch (error) {
    console.error("Failed to release media:", error);
  }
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
