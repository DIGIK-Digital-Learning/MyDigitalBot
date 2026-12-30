import { request } from "@/lib/admin/admin.api";

/* Chamadas HTTP dos serviços e custos (#362), só para a equipa DIGIK. */

const BASE = "/api/admin/services";

function send(url, method, body) {
  return request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const serviceUrl = (serviceId) => `${BASE}/${encodeURIComponent(serviceId)}`;
const costUrl = (serviceId, month) =>
  `${serviceUrl(serviceId)}/costs/${encodeURIComponent(month)}`;

/** `{ items }`: todos os serviços, ativos e inativos. */
export function fetchServices() {
  return request(BASE);
}

export function createService(body) {
  return send(BASE, "POST", body);
}

/** Só muda os campos enviados. */
export function updateService(serviceId, body) {
  return send(serviceUrl(serviceId), "PATCH", body);
}

export function deleteService(serviceId) {
  return send(serviceUrl(serviceId), "DELETE");
}

/** `{ items }`: os custos de um intervalo de meses («2026-01» a «2026-12»). */
export function fetchCosts(from, to) {
  const query = new URLSearchParams({ from, to });
  return request(`${BASE}/costs?${query}`);
}

/** `{ amount, source, originalAmount, originalCurrency, note }`. */
export function saveCost(serviceId, month, body) {
  return send(costUrl(serviceId, month), "PUT", body);
}

export function clearCost(serviceId, month) {
  return send(costUrl(serviceId, month), "DELETE");
}

/** `{ items }`: as alterações ao valor de um mês, da mais recente para trás. */
export function fetchCostHistory(serviceId, month) {
  return request(`${costUrl(serviceId, month)}/history`);
}
