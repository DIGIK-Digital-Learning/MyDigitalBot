/* Pedidos das páginas das perguntas (lista, exportação e detalhe). */

async function readJson(res, fallback) {
  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(data?.error || fallback);

  return data;
}

export async function fetchQuestionReports(orgId) {
  const res = await fetch(`/api/questions/reports?orgId=${orgId}`, {
    cache: "no-store",
  });
  const data = await readJson(res, "Failed to load questions.");

  return Array.isArray(data?.items) ? data.items : [];
}

export async function fetchQuestionsExport(orgId) {
  const res = await fetch(`/api/questions/export?orgId=${orgId}`, {
    cache: "no-store",
  });

  return readJson(res, "Failed to export questions.");
}

export async function fetchQuestionDetail(orgId, questionId) {
  const query = new URLSearchParams({ orgId: String(orgId), questionId });
  const res = await fetch(`/api/questions/report-detail?${query}`, {
    cache: "no-store",
  });

  return readJson(res, "Failed to load question detail.");
}

/* `adminVerdict` a null volta ao veredicto da IA. */
export async function updateAnswerVerdict(orgId, answerId, adminVerdict) {
  const res = await fetch(`/api/questions/answers/${answerId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId, adminVerdict }),
  });

  return readJson(res, "Failed to update verdict.");
}
