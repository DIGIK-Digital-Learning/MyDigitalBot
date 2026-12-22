/* Chamadas HTTP do Histórico de atividade. */

/** Uma página do histórico: `{ items, total }`. `query` já vem montada. */
export async function fetchAuditLog(query) {
  const response = await fetch(`/api/audit-log?${query}`);
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result?.error || "Failed to load activity log");
  }

  return {
    items: Array.isArray(result.items) ? result.items : [],
    total: Number(result.total) || 0,
  };
}
