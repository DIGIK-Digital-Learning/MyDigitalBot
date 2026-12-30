/* Chamadas HTTP da área de administração dos planos (#208), para os ecrãs. */

export async function request(url, init) {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data?.error || "Request failed");
    error.status = res.status;
    error.code = data?.code ?? null;
    throw error;
  }

  return data;
}

/** `{ isAdmin, orgId, plan, trying }`: para os clientes só `{ isAdmin: false }`. */
export function fetchAdminStatus() {
  return request("/api/admin/me");
}

/** `{ plans, organizations, internalPlanId, adminOrgId }`. */
export function fetchAdminOverview() {
  return request("/api/admin/overview");
}

export function changeOrganizationPlan(orgId, planId) {
  return request(`/api/admin/organizations/${encodeURIComponent(orgId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planId }),
  });
}

/* Limites próprios de uma organização; null = volta ao limite do plano. */
export function updateOrganizationLimits(orgId, limits) {
  return request(
    `/api/admin/organizations/${encodeURIComponent(orgId)}/limits`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limits }),
    },
  );
}

/* Prolonga a Demo de uma organização (por omissão, mais 7 dias). */
export function extendOrganizationPlan(orgId, days = 7) {
  return request(
    `/api/admin/organizations/${encodeURIComponent(orgId)}/extend`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ days }),
    },
  );
}

/* Escolhe o dia em que a Demo termina (`endsOn`: "2026-11-04"). */
export function setOrganizationPlanEnd(orgId, endsOn) {
  return request(`/api/admin/organizations/${encodeURIComponent(orgId)}/end`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endsOn }),
  });
}

/** `body` é `{ limits: { users: 100, … }, durationDays }`; null = sem limite. */
export function updatePlanLimits(planId, body) {
  return request(`/api/admin/plans/${encodeURIComponent(planId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/* O menu e a faixa voltam a perguntar quando o plano muda nesta página. */
export const ADMIN_PLAN_CHANGED_EVENT = "mdb:admin-plan-changed";

export function announceAdminPlanChanged() {
  window.dispatchEvent(new Event(ADMIN_PLAN_CHANGED_EVENT));
}

/* Liga o WhatsApp de uma organização à espera (#301): canal do Bird e WABA. */
export function connectOrganizationWhatsapp(orgId, { channelId, wabaId }) {
  return request(
    `/api/admin/organizations/${encodeURIComponent(orgId)}/whatsapp`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId, wabaId }),
    },
  );
}

/* Liga o Teams de uma organização à espera (#301). */
export function connectOrganizationTeams(orgId) {
  return request(
    `/api/admin/organizations/${encodeURIComponent(orgId)}/teams`,
    { method: "POST" },
  );
}

/* Preços dos planos (L1): por plano, o em vigor, os agendados e o histórico. */
export function fetchPlanPrices() {
  return request("/api/admin/plan-prices");
}

/** `{ planId, amount: "299,90", validFrom?: ISO, note? }`: sem validFrom = já. */
export function savePlanPrice(body) {
  return request("/api/admin/plan-prices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function cancelPlanPrice(priceId) {
  return request(`/api/admin/plan-prices/${encodeURIComponent(priceId)}`, {
    method: "DELETE",
  });
}

/** Propostas à medida (#332): `{ name, planId, amount, limits }`. */
export function createOffer(orgId, body) {
  return request(`/api/admin/organizations/${encodeURIComponent(orgId)}/offer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Histórico de propostas (#358): `{ items }`, da mais recente para a mais antiga. */
export function fetchOfferHistory(orgId) {
  return request(`/api/admin/organizations/${encodeURIComponent(orgId)}/offers`);
}

/* `action`: edit (com os campos em `body`), send, renew ou cancel. */
export function changeOffer(offerId, action, body = {}) {
  return request(`/api/admin/offers/${encodeURIComponent(offerId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, action }),
  });
}
