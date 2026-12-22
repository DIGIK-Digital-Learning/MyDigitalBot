import { getUserByAadObjectId } from "@/lib/repos/users/user.repo";
import {
  linkTeamsUserByEmail,
  savePendingTeamsInstallation,
  upsertPersonalInstallation,
} from "@/lib/services/teams/teamsConnection";
import {
  getAadObjectId,
  getConversationType,
  getFromId,
  getTenantId,
} from "@/lib/teams/activity";

export function userBelongsToOrganization(user, organizationId) {
  if (!user || !organizationId) {
    return false;
  }

  return Number(user.organization_id) === Number(organizationId);
}

function assistantBelongsToOrganization(assistant, organizationId) {
  if (!assistant || !organizationId) {
    return false;
  }

  const assistantOrganizationId =
    assistant.organization_id ?? assistant.org_id ?? null;

  return Number(assistantOrganizationId) === Number(organizationId);
}

export async function getTeamsUserForOrganization({ aadObjectId, organizationId }) {
  if (!aadObjectId || !organizationId) {
    return null;
  }

  const user = await getUserByAadObjectId(aadObjectId);

  if (!user) {
    return null;
  }

  if (!userBelongsToOrganization(user, organizationId)) {
    console.warn("[TEAMS] AAD user organization mismatch", {
      aadObjectId,

      expectedOrganizationId: organizationId,

      actualOrganizationId: user.organization_id,

      userId: user.id,
    });

    return null;
  }

  return user;
}

export async function assertAssistantMatchesOrganization(assistant, organizationId) {
  if (!assistantBelongsToOrganization(assistant, organizationId)) {
    const error = new Error(
      "Assistant does not belong to the Teams organization",
    );

    error.status = 403;

    throw error;
  }

  return assistant;
}

/*
 * Someone the bot does not know yet (#153): link them
 * by their Microsoft email, or keep the installation
 * until the admin adds them with that email.
 */
export async function resolveUnknownTeamsUser(activity, org) {
  const context = {
    organization: org,

    tenantId: getTenantId(activity),

    aadObjectId: getAadObjectId(activity),

    teamsUserId: getFromId(activity),

    serviceUrl: activity?.serviceUrl ?? null,

    conversationId: activity?.conversation?.id ?? null,

    conversationType: getConversationType(activity),
  };

  if (context.conversationType !== "personal" || !context.aadObjectId) {
    return null;
  }

  const result = await linkTeamsUserByEmail(context);

  if (result.linked) return result.user;

  console.log("[TEAMS] Could not link by email", { reason: result.reason });

  await savePendingTeamsInstallation(context);

  return null;
}

/** Guarda esta conversa pessoal como o sítio onde o bot fala com a pessoa. */
export function connectPersonalChat({ activity, org, assistant, userId }) {
  return upsertPersonalInstallation({
    organization_id: org.id,
    assistant_id: assistant.id,
    scope: "user",
    user_id: userId,
    tenant_id: getTenantId(activity),
    service_url: activity?.serviceUrl ?? null,
    conversation_id: activity?.conversation?.id ?? null,
    conversation_type: getConversationType(activity),
    teams_user_id: getFromId(activity),
    last_seen_at: new Date().toISOString(),
  });
}
