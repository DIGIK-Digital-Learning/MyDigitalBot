/*
 * Pedidos da página «Mensagens agendadas»: as agendadas, as sequências e os
 * utilizadores da organização (para a edição).
 */

/* O servidor limita cada página de utilizadores a este número. */
const USERS_PAGE_SIZE = 200;

/* As agendadas e as sequências (agendadas ou a decorrer), pedidas juntas. */
export async function fetchScheduledItems(orgId) {
  const [response, chainsResponse] = await Promise.all([
    fetch(`/api/scheduled-broadcasts?orgId=${orgId}&source=manual`, {
      method: "GET",
      cache: "no-store",
    }),
    fetch(`/api/message-chains?orgId=${orgId}`, { cache: "no-store" }),
  ]);

  const result = await response.json();
  const chainsResult = await chainsResponse.json();

  if (!response.ok) {
    throw new Error(result?.error || "Failed to load scheduled broadcasts.");
  }

  if (!chainsResponse.ok) {
    throw new Error(chainsResult?.error || "Failed to load chains.");
  }

  return {
    broadcasts: result.items ?? [],
    chains: chainsResult.items ?? [],
  };
}

/*
 * Todos os utilizadores da organização. A API devolve no máximo 200 por
 * página: lê-se até ao fim. Devolve null se `isCancelled()` passar a true a
 * meio (a página mudou de organização ou saiu).
 */
export async function fetchAllOrgUsers(orgId, isCancelled = () => false) {
  const all = [];
  let page = 1;
  let total = Infinity;

  while (all.length < total) {
    const response = await fetch(
      `/api/users?orgId=${orgId}&page=${page}&pageSize=${USERS_PAGE_SIZE}`,
      { cache: "no-store" },
    );

    if (!response.ok) throw new Error("Failed to load users");

    const result = await response.json();

    if (isCancelled()) return null;

    const list = Array.isArray(result?.items)
      ? result.items
      : Array.isArray(result)
        ? result
        : [];

    all.push(...list);

    total = Number.isFinite(Number(result?.total))
      ? Number(result.total)
      : all.length;

    if (list.length < USERS_PAGE_SIZE) break;

    page += 1;
  }

  return all;
}

/* O servidor valida o payload e recalcula o número de destinatários. */
export async function updateScheduledBroadcast(id, body) {
  const response = await fetch(`/api/scheduled-broadcasts/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();

  return { status: response.status, ok: response.ok, data };
}

export async function deleteScheduledBroadcast(id) {
  const response = await fetch(`/api/scheduled-broadcasts/${id}`, {
    method: "DELETE",
  });

  const data = await response.json();

  return { ok: response.ok, data };
}

/* Cancela uma sequência agendada ou para uma a decorrer. */
export async function closeMessageChain(chainId, orgId) {
  const response = await fetch(`/api/message-chains/${chainId}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId }),
  });
  const data = await response.json().catch(() => ({}));

  return { status: response.status, ok: response.ok, data };
}

export async function removeChainStep(chainId, stepIndex, orgId) {
  const response = await fetch(
    `/api/message-chains/${chainId}/steps/${stepIndex}?orgId=${orgId}`,
    { method: "DELETE" },
  );
  const data = await response.json().catch(() => ({}));

  return { status: response.status, ok: response.ok, data };
}

export async function updateChainStep(chainId, stepIndex, orgId, message) {
  const response = await fetch(
    `/api/message-chains/${chainId}/steps/${stepIndex}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId, message }),
    },
  );
  const data = await response.json().catch(() => ({}));

  return { status: response.status, ok: response.ok, data };
}
