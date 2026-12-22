/*
 * Chamadas HTTP do ecrã de Utilizadores (lista, modais e ações em massa).
 *
 * Cada função devolve o que o ecrã que a chama já usava: as leituras lançam
 * um erro quando o servidor recusa; as escritas devolvem `{ ok, ... }` para
 * o ecrã decidir o aviso (limite do plano, nome repetido, etc.).
 */

const JSON_HEADERS = { "Content-Type": "application/json" };

/* ---------- Lista e dados de apoio ---------- */

/** Uma página da lista: `{ items, total }`. */
export async function fetchUsersPage(orgId, page, pageSize) {
  const res = await fetch(
    `/api/users?orgId=${orgId}&page=${page}&pageSize=${pageSize}`,
  );
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load users.");
  }

  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total || 0),
  };
}

/** Os assistentes da organização (para atribuir e filtrar). */
export async function fetchOrgAssistants(orgId) {
  const res = await fetch(`/api/assistants?orgId=${orgId}`);
  const data = await res.json().catch(() => []);

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load assistants.");
  }

  return Array.isArray(data) ? data : [];
}

/** As tags (grupos) da organização. */
export async function fetchTags(orgId) {
  const res = await fetch(`/api/tags?orgId=${orgId}`);
  const data = await res.json().catch(() => []);

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load tags.");
  }

  return Array.isArray(data) ? data : [];
}

/* ---------- Um utilizador ---------- */

/**
 * Cria um utilizador. `{ ok: true }` ou `{ ok: false, data }` com o erro do
 * servidor (`{ code, plan, limit, error }`), ou `data: null` se não vier JSON.
 */
export async function createUser(body) {
  const res = await fetch("/api/users", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });

  if (res.ok) return { ok: true };

  let data = null;
  try {
    data = await res.json();
  } catch {
    // sem corpo JSON
  }
  return { ok: false, data };
}

/**
 * Atualiza um utilizador. `{ ok: true, data }` com o utilizador gravado, ou
 * `{ ok: false, errorText }` com o texto da resposta.
 */
export async function updateUser(body) {
  const res = await fetch("/api/users", {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    return { ok: false, errorText };
  }

  return { ok: true, data: await res.json().catch(() => ({})) };
}

/** Apaga um utilizador; lança um erro com o texto da resposta se falhar. */
export async function deleteUser(id) {
  const res = await fetch(`/api/users?id=${id}`, { method: "DELETE" });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    throw new Error(errorText || "Failed to delete user.");
  }
}

/* ---------- Importar ---------- */

/** Importa linhas já lidas da folha. `{ ok, data }` com o resumo ou o erro. */
export async function importUsers(orgId, users) {
  const res = await fetch("/api/users/import", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      organizationId: orgId,
      users,
    }),
  });

  return { ok: res.ok, data: await res.json() };
}

/* ---------- Tags ---------- */

/** Cria uma tag. `{ ok, status, data }` (409 = nome repetido). */
export async function createTag(orgId, name) {
  const res = await fetch("/api/tags", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ orgId, name }),
  });

  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, status: res.status, data: await res.json() };
}

/** Muda o nome de uma tag. `{ ok, status }` (409 = nome repetido). */
export async function renameTag(id, name) {
  const res = await fetch("/api/tags", {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify({ id, name }),
  });

  return { ok: res.ok, status: res.status };
}

/** Apaga uma tag (sem ler a resposta). */
export async function deleteTag(id) {
  await fetch(`/api/tags?id=${id}`, { method: "DELETE" });
}

/* ---------- Ações em massa ---------- */

/** Atribui um assistente a vários. `mode: "add"` junta-o aos que já têm. */
export async function bulkSetAssistant({ ids, assistantId, orgId, mode }) {
  const res = await fetch("/api/users/bulk", {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      ids,
      assistantId,
      orgId,
      ...(mode ? { mode } : {}),
    }),
  });

  if (res.ok) return { ok: true };
  return { ok: false, errorText: await res.text() };
}

/** Junta (`op: "add"`) ou tira tags de vários. */
export async function bulkModifyTags({ ids, tagIds, op, orgId }) {
  const res = await fetch("/api/users/bulk-tags", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ ids, tagIds, op, orgId }),
  });

  if (res.ok) return { ok: true };
  return { ok: false, errorText: await res.text() };
}

/** Apaga vários. `{ ok, data }` com `{ failedCount, failed }` ou o erro. */
export async function bulkDeleteUsers({ ids, orgId }) {
  const res = await fetch("/api/users/bulk", {
    method: "DELETE",
    headers: JSON_HEADERS,
    body: JSON.stringify({ ids, orgId }),
  });

  return { ok: res.ok, data: await res.json() };
}

/* ---------- Conversas de um utilizador ---------- */

/* O motivo que a API devolve, ou nada (o ecrã tem um texto para isso). */
async function errorText(res) {
  const data = await res.json().catch(() => null);
  return data?.error || "";
}

/** As conversas (threads) de um utilizador, tal como vêm da API. */
export async function fetchUserThreads(userId) {
  const res = await fetch(`/api/threads?userId=${userId}`);
  if (!res.ok) throw new Error(await errorText(res));

  const data = await res.json();
  return Array.isArray(data?.threads) ? data.threads : [];
}

/** As mensagens de uma conversa, tal como vêm da API. */
export async function fetchThreadMessages(threadId) {
  const res = await fetch(`/api/threads/${threadId}/messages`);

  if (!res.ok) {
    throw new Error(await errorText(res));
  }

  const data = await res.json();

  return Array.isArray(data?.messages)
    ? data.messages
    : Array.isArray(data)
      ? data
      : [];
}
