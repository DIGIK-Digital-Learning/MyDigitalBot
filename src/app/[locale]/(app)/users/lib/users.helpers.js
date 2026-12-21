/* Contas puras do ecrã de Utilizadores (sem React nem pedidos). */

/** Inicial para o avatar. */
export function initial(name = "") {
  return (name.trim()[0] || "?").toUpperCase();
}

/** Telefone para mostrar: "+351 912345678", ou o número completo. */
export function formatPhoneDisplay(user) {
  const code = user.phoneCountryCode || user.phone_country_code || "";
  const nat = user.phoneNational || user.phone_national || "";
  if (code || nat) return `${code} ${nat}`.trim();
  return user.phone || user.phone_national || "—";
}

/** Linha da API → o formato que a lista e os modais usam. */
export function normalizeUser(u) {
  return {
    id: u.id,
    name: u.name,
    // legacy full phone
    phone: u.phone_number ?? u.phoneNumber ?? "",
    // new fields from DB (if present)
    phoneCountryCode: u.phone_country_code ?? "",
    phoneNational: u.phone_national ?? "",
    email: u.email ?? "",
    tags: u.tag_names ?? (u.tags || []).map((t) => t.name) ?? [],
    tagIds: u.tag_ids ?? (u.tags || []).map((t) => t.id) ?? [],
    assistantId: u.assistant_id ?? null,
    assistantIds: u.assistant_ids ?? (u.assistant_id ? [u.assistant_id] : []),
    teamsAadObjectId: u.teams_aad_object_id,
    teamsFromId: u.teams_from_id,
    assistantName: u.assistantName ?? "—",
    organization_id: u.organization_id,
  };
}

/**
 * Filtra pela pesquisa (nome, telefones, email), por tags (tem de ter todas)
 * e por assistentes (basta um).
 */
export function filterUsers(users, { query, tagIds, assistantIds }) {
  return users.filter((u) => {
    const textOk = (
      u.name +
      " " +
      (u.phone || "") +
      " " +
      [u.phoneCountryCode, u.phoneNational].join(" ") +
      " " +
      (u.email || "")
    )
      .toLowerCase()
      .includes(query.toLowerCase());

    const tagsOk =
      tagIds.length === 0 || tagIds.every((id) => (u.tagIds || []).includes(id));

    const assistantOk =
      assistantIds.length === 0 ||
      assistantIds.some((id) => u.assistantIds.includes(id));

    return textOk && tagsOk && assistantOk;
  });
}

/** Opções do assistente na linha: com vários atribuídos, só os dele. */
export function rowAssistantOptions(user, assistants) {
  return assistants
    .filter((a) => user.assistantIds.length <= 1 || user.assistantIds.includes(a.id))
    .map((a) => ({ value: a.id, label: a.name }));
}

/**
 * Corpo do PATCH ao mudar o assistente na linha: com vários atribuídos só
 * muda o ativo; com um (ou nenhum) troca-o.
 */
export function rowAssistantPatch(user, newAssistantId) {
  return {
    id: user.id,
    assistantId: newAssistantId,
    ...(user.assistantIds.length > 1 ? {} : { assistantIds: [newAssistantId] }),
  };
}

/** Tags visíveis na linha e quantas ficam no «+n». */
export function splitTags(tags, max) {
  const all = Array.isArray(tags) ? tags : [];
  const shown = all.slice(0, max);
  return { shown, extra: all.length - shown.length };
}

/** Número de páginas (sempre pelo menos 1). */
export function totalPagesFor(total, pageSize) {
  return Math.max(1, Math.ceil(total / pageSize));
}
