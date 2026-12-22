/* Pedidos HTTP do ecrã das automações. */

async function readJson(res) {
  return res.json().catch(() => ({}));
}

/*
 * Regras, fila, envios, assistentes e o estado das correntes de leitura,
 * pedidos em paralelo. Falha se qualquer um falhar.
 */
export async function fetchAutomationsOverview(orgId) {
  const responses = await Promise.all([
    fetch(`/api/automations/rules?orgId=${orgId}`),
    fetch(`/api/automations/runs?orgId=${orgId}&limit=100`),
    fetch(`/api/automations/materialized?orgId=${orgId}&limit=100`),
    fetch(`/api/assistants?orgId=${orgId}`),
    fetch(`/api/organizations/messaging-feature?orgId=${orgId}&channel=whatsapp`),
  ]);

  const [rulesRes, runsRes, materializedRes, assistantsRes, featureRes] =
    responses;

  const [rulesData, runsData, materializedData, assistantsData, featureData] =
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

  if (!featureRes.ok) {
    throw new Error(
      featureData?.error || "Failed to load messaging feature settings.",
    );
  }

  return {
    rules: Array.isArray(rulesData?.items) ? rulesData.items : [],
    runs: Array.isArray(runsData?.items) ? runsData.items : [],
    materialized: Array.isArray(materializedData?.items)
      ? materializedData.items
      : [],
    assistants: Array.isArray(assistantsData) ? assistantsData : [],
    readChainsEnabled: Boolean(featureData?.item?.read_chains_enabled),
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

/* Devolve o estado guardado das correntes de leitura. */
export async function setReadChainsEnabled(orgId, enabled) {
  const res = await fetch("/api/organizations/messaging-feature", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      organizationId: orgId,
      channel: "whatsapp",
      readChainsEnabled: enabled,
    }),
  });

  const data = await readJson(res);

  if (!res.ok) {
    throw new Error(data?.error || "Failed to update read chain feature.");
  }

  return Boolean(data?.item?.read_chains_enabled);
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
