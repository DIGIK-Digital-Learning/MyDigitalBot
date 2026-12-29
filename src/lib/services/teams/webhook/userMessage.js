import {
  getAssistantById,
  getFirstAssistantInOrg,
} from "@/lib/repos/assistants/assistants.repo";
import { createMessage } from "@/lib/repos/conversations/messages.repo";
import {
  getGroupThreadForConversation,
  getUserThreadForChannel,
} from "@/lib/repos/conversations/threads.repo";
import { getOrganizationByTeamsTenantId } from "@/lib/repos/organizations/organizations.repo";
import { getGroupInstallationForConversation } from "@/lib/repos/teams/teamsInstallations.repo";
import { generateAssistantResponse } from "@/lib/services/openai/openaiResponses.service";
import { claimCollaboratorWeeklyMessage } from "@/lib/services/plans/collaboratorWeeklyLimit";
import { checkCollaboratorPlanActive } from "@/lib/services/plans/planExpiredNotice";
import { withConversationLanguage } from "@/lib/services/bot/conversationLanguage";
import {
  handleTeamsAssistantSwitch,
  isSwitchCommand,
} from "@/lib/services/teams/teamsAssistantSwitch";
import { getChannelPostContext } from "@/lib/services/teams/channelPostContext";
import { recordSystemAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import {
  botLocale,
  detectMessageLanguage,
  localeFromTeams,
} from "@/lib/bot/botLanguage";
import { botText } from "@/lib/bot/botTexts";
import {
  parseCommand,
  getAadObjectId,
  getConversationType,
  getTenantId,
} from "@/lib/teams/activity";
import { sendReply } from "@/lib/teams/sendReply";
import { runCommand } from "@/lib/services/teams/webhook/commands";
import { handleTeamsQuestionReply } from "@/lib/services/teams/webhook/questionReply";
import {
  assertTeamsThread,
  ensureTeamsConversation,
} from "@/lib/services/teams/webhook/teamsThread";
import {
  assertAssistantMatchesOrganization,
  getTeamsUserForOrganization,
  resolveUnknownTeamsUser,
} from "@/lib/services/teams/webhook/teamsUser";

const channel = "teams";

/* Numa conversa pessoal, o assistente da pessoa; num grupo, o da instalação. */
async function pickAssistantId({ activity, user, org }) {
  let assistantId = null;

  /*
   * Personal conversation:
   *
   * Assistant assigned to the user.
   */
  if (getConversationType(activity) === "personal") {
    assistantId = user.assistant_id;
  } else {
    /*
     * Group/channel:
     *
     * Use the Assistant stored on this Teams
     * installation.
     */
    const installation = await getGroupInstallationForConversation({
      tenantId: getTenantId(activity),

      conversationId: activity?.conversation?.id ?? null,

      teamId: activity?.channelData?.team?.id ?? null,
    });

    if (
      installation &&
      installation.organization_id != null &&
      Number(installation.organization_id) !== Number(org.id)
    ) {
      const error = new Error(
        "Teams installation does not belong to this organization",
      );

      error.status = 403;

      throw error;
    }

    assistantId = installation?.assistant_id ?? null;

    /*
     * Existing installations should have an
     * Assistant. This fallback also keeps old
     * installations working during migration.
     */
    if (!assistantId) {
      const fallbackAssistant = await getFirstAssistantInOrg(org.id);

      assistantId = fallbackAssistant?.id ?? null;
    }
  }

  return assistantId;
}

/* Fio desta conversa, criado ou migrado se for preciso. */
async function openTeamsThread({ activity, user, org, assistant, scope }) {
  const teamsConversationId = activity?.conversation?.id ?? null;

  let thread = null;

  if (scope === "user") {
    thread = await getUserThreadForChannel({
      userId: user.id,

      assistantId: assistant.id,

      channel,
    });
  } else {
    thread = await getGroupThreadForConversation({
      assistantId: assistant.id,

      channel,

      externalConversationId: teamsConversationId,
    });
  }

  if (thread) assertTeamsThread(thread, { assistant, scope });

  const ensured = await ensureTeamsConversation({
    thread,

    userId: scope === "user" ? user.id : null,

    assistant,

    organizationId: org.id,

    channel,

    scope,

    externalConversationId: teamsConversationId,

    /* Fio novo num canal: começa com a publicação da plataforma. */
    initialItems:
      !thread && scope === "group"
        ? await getChannelPostContext({
            conversationId: teamsConversationId,

            organizationId: org.id,
          })
        : [],
  });

  thread = ensured.thread;

  const openAiConversationId = ensured.conversationId;

  if (!openAiConversationId) {
    throw new Error(
      `Teams thread ${thread?.id ?? "unknown"} has no OpenAI Conversation ID`,
    );
  }

  /*
   * Validate again after a new thread may
   * have been created.
   */
  assertTeamsThread(thread, { assistant, scope });

  return { thread, conversationId: openAiConversationId };
}

/* Guarda a mensagem, pede a resposta ao assistente e envia-a. */
async function answerWithAssistant({
  activity,
  user,
  org,
  assistant,
  thread,
  scope,
  conversationId,
  message,
  locale,
}) {
  /*
   * Save incoming Teams message locally.
   */
  await createMessage({
    threadId: thread.id,

    userId: user.id,

    organizationId: org.id,

    assistantId: assistant.id,

    channel,

    messageId: activity.id ?? null,

    externalContactId: activity?.from?.id ?? null,

    content: message,

    role: "user",
  });

  await recordSystemAuditEvent(org.id, {
    action: AUDIT_ACTIONS.MESSAGE_RECEIVED,
    entityType: "user",
    entityId: user.id,
    entityLabel: user.name,
    details: { channel, scope },
  });

  const aiResponse = await generateAssistantResponse({
    assistant,

    conversationId,

    message,

    locale,
  });

  const text = String(aiResponse?.aiResponse ?? "").trim();

  if (!text) {
    throw new Error("OpenAI returned an empty Teams response");
  }

  const sent = await sendReply(activity, text);

  /*
   * Save Assistant response locally, with the
   * Teams activity id used by read receipts.
   */
  await createMessage({
    threadId: thread.id,

    userId: user.id,

    organizationId: org.id,

    assistantId: assistant.id,

    channel,

    messageId: sent?.id ?? null,

    externalContactId: null,

    content: text,

    role: "assistant",

    deliveryStatus: sent?.ok ? "accepted" : "failed",

    failedAt: sent?.ok ? null : new Date().toISOString(),
  });
}

/**
 * Mensagem de texto no Teams. Cada passo que trata a mensagem termina aqui; só
 * o que sobra chega ao assistente. A ordem conta:
 *
 *   comando → organização → pessoa → plano → troca de assistente
 *           → fio → pergunta → limite semanal → assistente
 */
export async function handleUserInteraction(activity) {
  const cmd = parseCommand(activity);

  /* --assistentes needs the user, so it goes on below (#155). */
  if (cmd.isCommand && !isSwitchCommand(cmd.command)) {
    const text = await runCommand(cmd, activity);

    await sendReply(activity, text);

    return;
  }

  const tenantId = getTenantId(activity);

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    /* Sem organização, a única pista da língua é a do Teams (#241). */
    await sendReply(
      activity,
      botText(localeFromTeams(activity?.locale), "teamsOrgNotConnected"),
    );

    return;
  }

  const aadObjectId = getAadObjectId(activity);

  const teamsConversationId = activity?.conversation?.id ?? null;

  const conversationType = getConversationType(activity);

  const message =
    typeof activity?.text === "string" ? activity.text.trim() : "";

  if (!aadObjectId || !teamsConversationId || !message) {
    await sendReply(
      activity,
      botText(botLocale({ organization: org }), "teamsMessageUnreadable"),
    );

    return;
  }

  /*
   * Resolve the user ONLY inside the tenant's
   * organization.
   */
  let user =
    (await getTeamsUserForOrganization({
      aadObjectId,
      organizationId: org.id,
    })) || (await resolveUnknownTeamsUser(activity, org));

  /*
   * #241: a língua em que o bot responde. Começa na da organização e
   * passa à do colaborador quando ele escreve claramente noutra. Um
   * toque num cartão (activity.value) não conta.
   */
  const typedText = activity?.value ? "" : message;

  if (!user) {
    await sendReply(
      activity,
      botText(
        detectMessageLanguage(typedText) || botLocale({ organization: org }),
        "teamsNotRegistered",
      ),
    );

    return;
  }

  user = await withConversationLanguage(user, typedText);

  const locale = botLocale({ organization: org, user });

  /*
   * A Demo da empresa terminou (#209): o assistente
   * não responde. Só a primeira mensagem recebe o aviso.
   */
  const planActive = await checkCollaboratorPlanActive({
    organization: org,
    user,
    channel: "teams",
  });

  if (!planActive.allowed) {
    if (planActive.notice) await sendReply(activity, planActive.notice);

    return;
  }

  /*
   * Assistant switch (#155): the "assistentes"
   * keyword, the --assistentes command or a tap
   * on the menu card. Personal chats only; a
   * group uses the assistant of its installation.
   */
  if (conversationType === "personal") {
    const switchResult = await handleTeamsAssistantSwitch({
      userId: user.id,

      text: message,

      value: activity?.value ?? null,

      isCommand: cmd.isCommand,

      locale,

      send: ({ text, attachments }) =>
        sendReply(activity, text ?? "", { attachments }),
    });

    if (switchResult.handled) return;
  } else if (cmd.isCommand) {
    await sendReply(activity, botText(locale, "switchPersonalOnly"));

    return;
  }

  const assistantId = await pickAssistantId({ activity, user, org });

  if (!assistantId) {
    throw new Error("No assistant is assigned to this Teams conversation");
  }

  /*
   * Supabase Assistant row.
   *
   * No OpenAI Assistant object exists anymore.
   */
  const assistant = await getAssistantById(assistantId);

  await assertAssistantMatchesOrganization(assistant, org.id);

  const scope = conversationType === "personal" ? "user" : "group";

  const { thread, conversationId } = await openTeamsThread({
    activity,
    user,
    org,
    assistant,
    scope,
  });

  /*
   * Limite semanal do colaborador: 100 mensagens por
   * semana no Teams, contando também as menções ao bot
   * nos grupos.
   */
  const claimWeeklyMessage = ({ kind }) =>
    claimCollaboratorWeeklyMessage({
      organization: org,
      user,
      channel: "teams",
      kind,
      sourceId: activity?.id ?? null,
    });

  /*
   * Quiz, survey or open question (#151): the
   * answer is recorded and gets its feedback
   * without going to the assistant.
   */
  if (scope === "user") {
    const questionResult = await handleTeamsQuestionReply({
      activity,

      user,

      org,

      assistant,

      thread,

      conversationId,

      claimWeeklyMessage,
    });

    if (questionResult.handled) return;
  }

  /*
   * Acima do limite da semana o assistente não é
   * chamado: só a primeira vez recebe o aviso, as
   * seguintes ficam sem resposta até segunda-feira.
   */
  const weekly = await claimWeeklyMessage({ kind: "assistant" });

  if (!weekly.allowed) {
    if (weekly.notice) await sendReply(activity, weekly.notice);

    return;
  }

  await answerWithAssistant({
    activity,
    user,
    org,
    assistant,
    thread,
    scope,
    conversationId,
    message,
    locale,
  });
}
