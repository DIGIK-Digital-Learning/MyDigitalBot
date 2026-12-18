/* Chamadas HTTP da loja («Plano e pagamento»), para os ecrãs. */

async function readJson(response) {
  return response.json().catch(() => ({}));
}

export async function fetchBilling(orgId) {
  const response = await fetch(`/api/billing?orgId=${encodeURIComponent(orgId)}`);
  const data = await readJson(response);
  if (!response.ok) throw new Error(data.error || `billing ${response.status}`);
  return data.item;
}

/** Devolve { redirectUrl } ou lança um erro com `code` e `fields`. */
export async function startCheckout(orgId, { planId, billing, locale }) {
  const response = await fetch("/api/billing/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId, planId, billing, locale }),
  });
  const data = await readJson(response);
  if (!response.ok) {
    const error = new Error(data.error || `checkout ${response.status}`);
    error.code = data.code || null;
    error.fields = data.fields || null;
    throw error;
  }
  return data;
}

export async function settleTestPayment(orgId, purchaseId, outcome) {
  const response = await fetch("/api/billing/test-payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId, purchaseId, outcome }),
  });
  const data = await readJson(response);
  if (!response.ok) throw new Error(data.error || `test-payment ${response.status}`);
  return data;
}
