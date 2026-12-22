/* Pedidos HTTP das páginas de grupos do Teams (#165). */

export async function fetchTeamsGroups(orgId) {
  const res = await fetch(`/api/teams-groups?orgId=${orgId}`, {
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || "Failed to load Teams groups.");
  }

  return Array.isArray(data?.items) ? data.items : [];
}

/*
 * Grupo, mensagens e assistentes da organização, pedidos em paralelo. Só a
 * falha do grupo conta: sem assistentes, a lista fica vazia.
 */
export async function fetchTeamsGroupDetail(groupId, orgId) {
  const [groupRes, assistantsRes] = await Promise.all([
    fetch(`/api/teams-groups/${encodeURIComponent(groupId)}`, {
      cache: "no-store",
    }),
    fetch(`/api/assistants?orgId=${orgId}`, { cache: "no-store" }),
  ]);

  const data = await groupRes.json().catch(() => ({}));
  const assistantsData = await assistantsRes.json().catch(() => ({}));

  if (!groupRes.ok) {
    throw new Error(data?.error || "Failed to load Teams group.");
  }

  return {
    group: data.group,
    messages: Array.isArray(data.messages) ? data.messages : [],
    /* A rota de assistentes devolve a lista diretamente. */
    assistants: Array.isArray(assistantsData)
      ? assistantsData
      : Array.isArray(assistantsData?.items)
        ? assistantsData.items
        : [],
  };
}

export async function fetchTeamsGroupMembers(groupId) {
  const res = await fetch(
    `/api/teams-groups/${encodeURIComponent(groupId)}/members`,
    { cache: "no-store" },
  );
  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(data?.error || "Failed to load members.");

  return Array.isArray(data?.items) ? data.items : [];
}

export async function updateTeamsGroup(groupId, patch) {
  const res = await fetch(`/api/teams-groups/${encodeURIComponent(groupId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });

  if (!res.ok) throw new Error("Failed to save Teams group.");
}
