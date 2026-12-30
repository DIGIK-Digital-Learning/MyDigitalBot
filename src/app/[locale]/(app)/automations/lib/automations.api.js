/* Pedidos HTTP do ecrã das automações. */

async function readJson(res) {
  return res.json().catch(() => ({}));
}

/*
 * Regras, fila, envios e assistentes, pedidos em paralelo. Falha se qualquer
 * um falhar.
 */
export async function fetchAutomationsOverview(orgId) {
  const responses = await Promise.all([
    fetch(`/api/automations/rules?orgId=${orgId}`),
    fetch(`/api/automations/runs?orgId=${orgId}&limit=100`),
    fetch(`/api/automations/materialized?orgId=${orgId}&limit=100`),
    fetch(`/api/assistants?orgId=${orgId}`),
  ]);

  const [rulesRes, runsRes, materializedRes, assistantsRes] = responses;

  const [rulesData, runsData, materializedData, assistantsData] =
    await Promise.all(responses.map(readJson));

  if (!rulesRes.ok) {
    throw new Error(rulesData?.error || "Failed to load automation rules.");
  }

  if (!runsRes.ok) {
    throw new Error(runsData?.error || "Failed to load automation queue.");
  }

  if (!materializedRes.ok) {
    throw new Error(
      materializedData?.error || "Failed to load automation deliveries.",
    );
  }

  if (!assistantsRes.ok) {
    throw new Error(assistantsData?.error || "Failed to load assistants.");
  }

  return {
    rules: Array.isArray(rulesData?.items) ? rulesData.items : [],
    runs: Array.isArray(runsData?.items) ? runsData.items : [],
    materialized: Array.isArray(materializedData?.items)
      ? materializedData.items
      : [],
    assistants: Array.isArray(assistantsData) ? assistantsData : [],
  };
}

/*
 * Cria (sem id) ou altera (com id) uma regra. Devolve a resposta tal como
 * veio: quem chama decide os avisos de plano e de canal por ligar.
 */
export async function saveAutomationRule(orgId, ruleInput) {
  const isEdit = Boolean(ruleInput.id);

  const res = await fetch(
    isEdit ? `/api/automations/rules/${ruleInput.id}` : "/api/automations/rules",
    {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organization_id: orgId, ...ruleInput }),
    },
  );

  return { ok: res.ok, data: await readJson(res) };
}

export async function setAutomationRuleActive(ruleId, isActive) {
  const res = await fetch(`/api/automations/rules/${ruleId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_active: isActive }),
  });

  return { ok: res.ok, data: await readJson(res) };
}

export async function deleteAutomationRule(ruleId) {
  const res = await fetch(`/api/automations/rules/${ruleId}`, {
    method: "DELETE",
  });

  const data = await readJson(res);

  if (!res.ok) {
    throw new Error(data?.error || "Failed to delete automation rule");
  }
}

/* Corre à mão um dos trabalhos das automações (inatividade, materializar). */
export async function runAutomationJob(job, orgId) {
  const res = await fetch(`/api/automations/run/${job}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ organizationId: orgId, limit: 100 }),
  });

  const data = await readJson(res);

  if (!res.ok) {
    throw new Error(data?.error || "Cron failed");
  }
}
