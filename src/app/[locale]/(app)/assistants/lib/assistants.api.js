/* Pedidos HTTP do ecrã dos assistentes. */

async function readJson(res, fallback = {}) {
  return res.json().catch(() => fallback);
}

/* Lista da organização; uma resposta que não seja lista conta como vazia. */
export async function fetchAssistants(orgId) {
  const res = await fetch(`/api/assistants?orgId=${orgId}`);
  const data = await readJson(res, []);

  return Array.isArray(data) ? data : [];
}

export async function fetchAssistant(assistantId) {
  const res = await fetch(`/api/assistants/${assistantId}`);
  return res.json();
}

export async function fetchAssistantStore(assistantId, storeId) {
  const res = await fetch(`/api/assistants/${assistantId}/vector-store/${storeId}`);
  return res.json();
}

/*
 * As escritas devolvem `{ ok, error, statusText }` em vez de lançar: quem
 * chama escolhe o aviso (limite do plano ou erro com o motivo do servidor).
 */
export async function createAssistant(orgId, { name, description, instructions }) {
  const res = await fetch("/api/assistants", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      organizationId: orgId,
      name,
      description,
      instructions,
    }),
  });

  if (res.ok) return { ok: true };

  return { ok: false, error: await readJson(res) };
}

export async function updateAssistant(assistantId, { name, description, instructions }) {
  const res = await fetch(`/api/assistants/${assistantId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, description, instructions }),
  });

  if (res.ok) return { ok: true };

  return { ok: false, error: await readJson(res), statusText: res.statusText };
}

export async function deleteAssistant(assistantId) {
  const res = await fetch(`/api/assistants/${assistantId}`, {
    method: "DELETE",
  });

  if (res.ok) return { ok: true };

  return { ok: false, error: await readJson(res), statusText: res.statusText };
}

/* Cria a coleção de ficheiros a partir dos ficheiros já enviados ao Storage. */
export async function createAssistantStore(assistantId, { storeName, files }) {
  const res = await fetch(`/api/assistants/${assistantId}/vector-store`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ storeName, files }),
  });
  const data = await readJson(res);

  return { ok: res.ok, error: data };
}

export async function updateAssistantStore(
  assistantId,
  storeId,
  { storeName, files, removedFileIds },
) {
  const res = await fetch(
    `/api/assistants/${assistantId}/vector-store/${storeId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeName, files, removedFileIds }),
    },
  );
  const data = await readJson(res);

  return { ok: res.ok, error: data };
}

export async function deleteAssistantStore(assistantId, storeId) {
  const res = await fetch(
    `/api/assistants/${assistantId}/vector-store/${storeId}`,
    { method: "DELETE" },
  );

  if (res.ok) return { ok: true };

  return { ok: false, error: await readJson(res), statusText: res.statusText };
}
