import { countRows } from "./analyticsBase.repo";

/** Total de assistentes da organização. */
export async function getAssistantMetrics(orgId) {
  const total = await countRows("assistant", (q) =>
    q.eq("organization_id", orgId),
  );

  return { total };
}
