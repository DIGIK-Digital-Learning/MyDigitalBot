import {
  getAssistantById,
  getFirstAssistantInOrg,
} from "@/lib/repos/assistants/assistants.repo";
import { getGroupThreadForConversation } from "@/lib/repos/conversations/threads.repo";
import { getOrganizationByTeamsTenantId } from "@/lib/repos/organizations/organizations.repo";
import {
  deactivateGroupInstallation,
  getTeamsInstallationByConversation,
  upsertTeamsInstallation,
} from "@/lib/repos/teams/teamsInstallations.repo";
import { updateUser } from "@/lib/repos/users/user.repo";
import { botLocale, localeFromTeams } from "@/lib/bot/botLanguage";
import { botText } from "@/lib/bot/botTexts";
import {
  getAadObjectId,
  getConversationType,
  getFromId,
  getGroupName,
  getTenantId,
} from "@/lib/teams/activity";
import { getTeamName } from "@/lib/teams/members";
import { sendReply } from "@/lib/teams/sendReply";
import { replyLocale } from "@/lib/services/teams/webhook/replyLocale";
import {
  assertTeamsThread,
  ensureTeamsConversation,
} from "@/lib/services/teams/webhook/teamsThread";
import {
  assertAssistantMatchesOrganization,
  connectPersonalChat,
  getTeamsUserForOrganization,
  resolveUnknownTeamsUser,
} from "@/lib/services/teams/webhook/teamsUser";

export async function handleUserInstallation(activity) {
  const aadObjectId = getAadObjectId(activity);

  const tenantId = getTenantId(activity);

  const teamsUserId = getFromId(activity);

  const conversationId = activity?.conversation?.id ?? null;

  const serviceUrl = activity?.serviceUrl ?? null;

  if (
    !aadObjectId ||
    !teamsUserId ||
    !conversationId ||
    !serviceUrl ||
    !tenantId
  ) {
    console.warn("[TEAMS install] Missing required fields", {
      aadObjectId,
      teamsUserId,
      conversationId,
      serviceUrl,
      tenantId,
    });

    await sendReply(
      activity,
      botText(await replyLocale(activity), "teamsActivityIncomplete"),
    );

    return;
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    await sendReply(
      activity,
      botText(localeFromTeams(activity?.locale), "teamsOrgNotConnected"),
    );

    return;
  }

  const user =
    (await getTeamsUserForOrganization({
      aadObjectId,

      organizationId: org.id,
    })) || (await resolveUnknownTeamsUser(activity, org));

  if (!user) {
    await sendReply(
      activity,
      botText(botLocale({ organization: org }), "teamsNotRegistered"),
    );

    return;
  }

  const assistant = await getAssistantById(user.assistant_id);

  await assertAssistantMatchesOrganization(assistant, org.id);

  const installation = await connectPersonalChat({
    activity,
    org,
    assistant,
    userId: user.id,
  });

  try {
    if (user.teams_from_id !== teamsUserId) {
      await updateUser(user.id, {
        teamsFromId: teamsUserId,
      });
    }
  } catch (error) {
    console.error("[TEAMS] Failed to sync teamsFromId", {
      userId: user.id,

      teamsUserId,

      installationId: installation?.id,

      error,
    });
  }

  await sendReply(
    activity,
    botText(botLocale({ organization: org, user }), "teamsInstallDone"),
  );
}

export async function handleGroupInstallation(activity) {
  const tenantId = getTenantId(activity);

  const serviceUrl = activity?.serviceUrl ?? null;

  const conversationId = activity?.conversation?.id ?? null;

  const conversationType = getConversationType(activity);

  const teamAadGroupId = activity?.channelData?.team?.aadGroupId ?? null;

  const teamId = activity?.channelData?.team?.id ?? null;

  const channelId = activity?.channelData?.channel?.id ?? null;

  if (!tenantId || !serviceUrl || !conversationId) {
    console.warn("[TEAMS group install] Missing fields:", {
      tenantId,
      serviceUrl,
      conversationId,
      conversationType,
    });

    return;
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    await sendReply(
      activity,
      botText(localeFromTeams(activity?.locale), "teamsOrgNotConnectedGroup"),
    );

    return;
  }

  /*
   * Ao reinstalar, o grupo mantém o assistente e o nome que o administrador
   * escolheu na página de grupos (#165).
   */
  const existing = await getTeamsInstallationByConversation({
    tenantId,

    conversationId,
  });

  const keepExisting =
    existing && Number(existing.organization_id) === Number(org.id);

  const defaultAssistant =
    keepExisting && existing.assistant_id
      ? await getAssistantById(existing.assistant_id)
      : await getFirstAssistantInOrg(org.id);

  if (!defaultAssistant) {
    throw new Error("Organization does not have an assistant");
  }

  await assertAssistantMatchesOrganization(defaultAssistant, org.id);

  const groupName =
    (keepExisting && existing.name) ||
    getGroupName(activity) ||
    (await getTeamName({ serviceUrl, teamId }));

  await upsertTeamsInstallation({
    organization_id: org.id,

    assistant_id: defaultAssistant.id,

    name: groupName || null,

    is_active: true,

    scope: "group",

    user_id: null,

    tenant_id: tenantId,

    service_url: serviceUrl,

    conversation_id: conversationId,

    conversation_type: conversationType,

    teams_user_id: null,

    team_aad_group_id: teamAadGroupId,

    team_id: teamId,

    channel_id: channelId,

    last_seen_at: new Date().toISOString(),
  });

  const channel = "teams";

  let thread = await getGroupThreadForConversation({
    assistantId: defaultAssistant.id,

    channel,

    externalConversationId: conversationId,
  });

  const threadRules = {
    assistant: defaultAssistant,
    scope: "group",
    label: "Group thread",
  };

  if (thread) assertTeamsThread(thread, threadRules);

  /*
   * Create or migrate the OpenAI Conversation.
   */
  const ensured = await ensureTeamsConversation({
    thread,

    userId: null,

    assistant: defaultAssistant,

    organizationId: org.id,

    channel,

    scope: "group",

    externalConversationId: conversationId,
  });

  thread = ensured.thread;

  assertTeamsThread(thread, threadRules);

  console.log("[TEAMS group install] Conversation ready", {
    dbThreadId: thread.id,

    openAiConversationId: ensured.conversationId,

    teamsConversationId: conversationId,
  });

  await sendReply(
    activity,

    botText(
      botLocale({ organization: org }),
      conversationType === "channel"
        ? "teamsAddedToChannel"
        : "teamsAddedToChat",
    ),
  );
}

export async function handleInstallationRemoved(activity) {
  console.log("[TEAMS] Installation removed", {
    conversationId: activity?.conversation?.id ?? null,

    tenantId: getTenantId(activity),
  });

  const tenantId = getTenantId(activity);

  const conversationId = activity?.conversation?.id ?? null;

  if (tenantId && conversationId) {
    await deactivateGroupInstallation({ tenantId, conversationId });
  }
}
