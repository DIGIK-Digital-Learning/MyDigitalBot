/**
 * O plano, os limites e quanto já está gasto, para os ecrãs mostrarem
 * contadores ("6 / 20" automações, "2 / 100" agendadas, "3 / 10" envios de
 * hoje em cada canal) e avisarem antes de enviar.
 *
 * O "gasto" usa as mesmas contagens que as rotas usam para recusar: o
 * número que se vê no ecrã ("6 / 20") é o que o servidor compara.
 *
 * Nota: platformAdmin.service tem uma contagem parecida (organizationUsage),
 * que inclui também os tipos personalizados. Juntar as duas mudaria a
 * resposta desta rota, por isso ficou para depois.
 */
import { dailySendsDayStart, dailySendsResetAt } from "@/lib/plans/dailySends";
import { countAssistantsByOrg } from "@/lib/repos/assistants/assistants.repo";
import { countAutomationRulesByOrg } from "@/lib/repos/automations/automationRules.repo";
import { countManualQueuedBroadcasts } from "@/lib/repos/broadcast/scheduledBroadcasts.repo";
import { countSavedTrackedLinks } from "@/lib/repos/broadcast/trackedLinkSaved.repo";
import { countMembers } from "@/lib/repos/organizations/organizationMembers.repo";
import { countAdminDailySends } from "@/lib/repos/plans/adminDailySends.repo";
/* Colaboradores + contas da Equipa: partilham os lugares do plano (#247). */
import { countSeatsByOrg } from "@/lib/repos/users/user.repo";
import { getOrgLimits } from "./planLimits";

export async function getPlanLimitsOverview(orgId, { now = new Date() } = {}) {
  const [
    { plan, limits, expiresAt, expired },
    users,
    teamMembers,
    assistants,
    automations,
    scheduledMessages,
    dailySends,
    trackedLinks,
  ] = await Promise.all([
    getOrgLimits(orgId),
    countSeatsByOrg(orgId),
    countMembers(orgId),
    countAssistantsByOrg(orgId),
    countAutomationRulesByOrg(orgId),
    countManualQueuedBroadcasts(orgId),
    countAdminDailySends(orgId, dailySendsDayStart(now)),
    countSavedTrackedLinks(orgId),
  ]);

  return {
    plan,
    limits,
    usage: {
      users,
      teamMembers,
      assistants,
      automations,
      scheduledMessages,
      dailySends,
      trackedLinks,
    },
    /* Quando os envios de hoje voltam a 0 (00:01 de Lisboa, #188). */
    dailySendsResetAt: dailySendsResetAt(now),
    expiresAt,
    expired,
  };
}
