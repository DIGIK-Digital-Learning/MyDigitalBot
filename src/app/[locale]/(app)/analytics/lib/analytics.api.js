/* Pedidos HTTP do ecrã das métricas. */

export async function fetchAnalyticsOverview(orgId, period) {
  const res = await fetch(`/api/analytics/overview?orgId=${orgId}&period=${period}`, {
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Failed to load analytics.");
  }

  return data;
}

/*
 * Detalhe para o Excel. `null` quando o servidor não o dá: o Excel sai só
 * com o resumo.
 */
export async function fetchAnalyticsExportDetail(orgId, period) {
  const response = await fetch(
    "/api/analytics/export?orgId=" + orgId + "&period=" + period,
    { cache: "no-store" },
  );
  const payload = await response.json().catch(() => null);

  return response.ok && payload?.ok ? payload : null;
}
