/* Chamadas HTTP das Definições da organização (dados, logótipo e favicon). */

const JSON_HEADERS = { "Content-Type": "application/json" };

/**
 * As definições da organização. Devolve o `item`; lança um erro com a
 * mensagem do servidor (ou `fallbackMessage`) se falhar.
 */
export async function fetchOrganizationSettings(orgId, fallbackMessage) {
  const response = await fetch(
    `/api/organizations/settings?orgId=${encodeURIComponent(orgId)}`,
    { cache: "no-store" },
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || fallbackMessage);

  return payload.item;
}

/**
 * Grava as definições. `{ ok, status, item, error }`: o ecrã decide o texto
 * (409 = o tenant do Teams já é de outra organização).
 */
export async function saveOrganizationSettings(orgId, form) {
  const response = await fetch("/api/organizations/settings", {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify({ orgId, ...form }),
  });
  const payload = await response.json().catch(() => ({}));

  return {
    ok: response.ok,
    status: response.status,
    item: payload.item,
    error: payload.error,
  };
}

/**
 * Envia o logótipo ou o favicon (`variant`: "logo" | "favicon"). Devolve o
 * `item` da organização; lança um erro se falhar.
 */
export async function uploadBrandingImage(variant, orgId, file, fallbackMessage) {
  const body = new FormData();
  body.set("orgId", String(orgId));
  body.set(variant, file);

  const response = await fetch(`/api/organizations/${variant}`, {
    method: "POST",
    body,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || fallbackMessage);

  return payload.item;
}

/** Volta ao logótipo ou favicon por omissão. Devolve o `item`. */
export async function resetBrandingImage(variant, orgId, fallbackMessage) {
  const response = await fetch(`/api/organizations/${variant}`, {
    method: "DELETE",
    headers: JSON_HEADERS,
    body: JSON.stringify({ orgId }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || fallbackMessage);

  return payload.item;
}
