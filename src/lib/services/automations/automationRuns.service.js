/**
 * As listas da página de automações: a fila e as entregas. Leem com a sessão
 * de quem pede (RLS), nunca com a service role.
 */
import { getSessionReadClient } from "@/lib/db/readAccess";
import {
  getAutomationRunsInOrg,
  getMaterializedRunsInOrg,
} from "@/lib/repos/automations/automationRuns.repo";

export async function listAutomationRuns(orgAuth, { limit }) {
  return getAutomationRunsInOrg(getSessionReadClient(orgAuth), orgAuth.orgId, { limit });
}

export async function listMaterializedRuns(orgAuth, { limit }) {
  return getMaterializedRunsInOrg(getSessionReadClient(orgAuth), orgAuth.orgId, { limit });
}
