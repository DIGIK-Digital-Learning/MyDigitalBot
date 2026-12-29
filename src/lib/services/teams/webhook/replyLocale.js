import { getOrganizationByTeamsTenantId } from "@/lib/repos/organizations/organizations.repo";
import { botLocale, localeFromTeams } from "@/lib/bot/botLanguage";
import { getAadObjectId, getTenantId } from "@/lib/teams/activity";
import { getTeamsUserForOrganization } from "@/lib/services/teams/webhook/teamsUser";

/**
 * Língua das respostas que não dependem de saber quem escreve (#345): a do
 * colaborador, senão a da organização, senão a do Teams.
 *
 * Só escolhe a língua, não autoriza nada. Se a base de dados falhar, o bot
 * responde na mesma, na língua do Teams.
 */
export async function replyLocale(activity) {
  const fallback = localeFromTeams(activity?.locale);
  const tenantId = getTenantId(activity);
  if (!tenantId) return fallback;

  try {
    const organization = await getOrganizationByTeamsTenantId(tenantId);
    if (!organization) return fallback;

    const user = await getTeamsUserForOrganization({
      aadObjectId: getAadObjectId(activity),
      organizationId: organization.id,
    });

    return botLocale({ organization, user });
  } catch (error) {
    console.warn("[TEAMS] Could not read the reply language", {
      message: error?.message || String(error),
    });
    return fallback;
  }
}
