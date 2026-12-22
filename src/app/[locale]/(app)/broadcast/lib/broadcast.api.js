/* Chamadas HTTP da página de envio. */

export async function fetchTrackedLinkLibrary(orgId) {
  const res = await fetch(
    `/api/tracked-links/library?orgId=${encodeURIComponent(orgId)}`,
    { cache: "no-store" },
  );
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Could not load tracked links");
  }

  return Array.isArray(data?.items) ? data.items : [];
}

/*
 * Elimina um link da biblioteca (#189). Devolve a resposta do servidor:
 * `{ ok: true }` ou `{ code: "TRACKED_LINK_IN_USE", reason }` quando o link
 * ainda está numa agendada ou numa corrente.
 */
export async function deleteTrackedLinkFromLibrary(orgId, id) {
  const res = await fetch(
    `/api/tracked-links/library?orgId=${encodeURIComponent(orgId)}&id=${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
  const data = await res.json().catch(() => ({}));

  if (!res.ok && data?.code !== "TRACKED_LINK_IN_USE") {
    throw new Error(data?.error || "Could not delete tracked link");
  }

  return data;
}

/* Pede uma imagem à IA; devolve `{ image, contentType }` (image em base64). */
export async function requestBroadcastImage({ orgId, prompt }) {
  const res = await fetch("/api/broadcast/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId, prompt }),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data?.image) {
    throw new Error(data?.error || "Image generation failed");
  }

  return { image: data.image, contentType: data.contentType || "image/jpeg" };
}

/* Pede um texto à IA (ou uma alteração ao texto que já lá está). */
export async function requestTextSuggestion({
  orgId,
  kind,
  prompt,
  currentText,
}) {
  const res = await fetch("/api/broadcast/suggest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId, kind, prompt, currentText }),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data?.text) throw new Error("Suggestion failed");

  return data.text;
}

/* =========================================================
   Página «Enviar mensagem»
   ========================================================= */

export async function fetchBroadcastUsers(orgId) {
  const res = await fetch(`/api/users?orgId=${orgId}`);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to fetch users");
  }

  return data;
}

/* Assistentes e grupos (tags) para os filtros dos destinatários. */
export async function fetchRecipientFilters(orgId) {
  const [assistantsData, tagsData] = await Promise.all([
    fetch(`/api/assistants?orgId=${orgId}`).then((r) => r.json()),
    fetch(`/api/tags?orgId=${orgId}`).then((r) => r.json()),
  ]);

  return { assistantsData, tagsData };
}

export async function fetchReadChainsEnabled(orgId) {
  const res = await fetch(
    `/api/organizations/messaging-feature?orgId=${orgId}&channel=whatsapp`,
  );

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load read chain feature.");
  }

  return Boolean(data?.item?.read_chains_enabled);
}

/* Só os grupos onde o bot ainda está podem receber mensagens. */
export async function fetchActiveTeamsGroups(orgId) {
  const res = await fetch(`/api/teams-groups?orgId=${orgId}`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(data?.error || "Failed to load groups.");

  return (Array.isArray(data?.items) ? data.items : []).filter(
    (group) => group.isActive,
  );
}

/*
 * Pedidos de envio. `request` é o `fetch` ou o `sendRequest` do
 * useSendProgress (que mostra a faixa «a enviar» enquanto espera). Devolvem
 * `{ ok, data }`: quem chama decide o aviso.
 */
function postJson(request, url, body) {
  return request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function readJson(res) {
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

/* Envio já, a colaboradores. A resposta pode não ser JSON: segue o texto. */
export async function sendBroadcastNow(request, channel, payload) {
  const endpoint =
    channel === "whatsapp" ? "/api/broadcast/whatsapp" : "/api/broadcast/teams";

  const res = await postJson(request, endpoint, payload);
  const text = await res.text();
  let data;

  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return { ok: res.ok, data };
}

export async function scheduleBroadcast(request, body) {
  return readJson(await postJson(request, "/api/broadcast/schedule", body));
}

export async function sendReadChain(request, body) {
  return readJson(await postJson(request, "/api/broadcast/read-chain", body));
}

export async function sendToTeamsGroups(payload) {
  return readJson(await postJson(fetch, "/api/broadcast/teams-groups", payload));
}
