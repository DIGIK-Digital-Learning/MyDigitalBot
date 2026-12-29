import { getAssistantById } from "@/lib/repos/assistants/assistants.repo";
import { getOrganizationByTeamsTenantId } from "@/lib/repos/organizations/organizations.repo";
import {
  getUserByAadObjectId,
  getUserByEmail,
  getUserById,
  updateUser,
} from "@/lib/repos/users/user.repo";
import { botText } from "@/lib/bot/botTexts";
import { botLocale, localeFromTeams } from "@/lib/bot/botLanguage";
import {
  getAadObjectId,
  getConversationType,
  getFromId,
  getTenantId,
} from "@/lib/teams/activity";
import { replyLocale } from "@/lib/services/teams/webhook/replyLocale";
import {
  assertAssistantMatchesOrganization,
  connectPersonalChat,
  getTeamsUserForOrganization,
  resolveUnknownTeamsUser,
  userBelongsToOrganization,
} from "@/lib/services/teams/webhook/teamsUser";

/* Sem organização, a única pista da língua é a do Teams (#241). */
function orgNotConnected(activity) {
  return botText(localeFromTeams(activity?.locale), "teamsOrgNotConnected");
}

/*
 * O Teams não enviou tudo o que é preciso para ligar a conta. Quem escreve
 * recebe o passo seguinte; o que falta fica no registo do servidor (#345).
 */
async function activityIncomplete(activity) {
  console.warn("[TEAMS command] Missing required fields", {
    tenantId: Boolean(getTenantId(activity)),
    aadObjectId: Boolean(getAadObjectId(activity)),
    teamsUserId: Boolean(getFromId(activity)),
    conversationId: Boolean(activity?.conversation?.id),
    serviceUrl: Boolean(activity?.serviceUrl),
  });

  return botText(await replyLocale(activity), "teamsActivityIncomplete");
}

async function cmdWhoAmI(activity) {
  const tenantId = getTenantId(activity);

  const aadObjectId = getAadObjectId(activity);

  const fromId = getFromId(activity);

  const locale = await replyLocale(activity);

  return [
    `${botText(locale, "teamsIdCompany")}: ${tenantId || "-"}`,
    `${botText(locale, "teamsIdUser")}: ${fromId || "-"}`,
    `${botText(locale, "teamsIdMicrosoft")}: ${aadObjectId || "-"}`,
  ].join("<br>");
}

async function cmdConnect(activity) {
  const tenantId = getTenantId(activity);

  const aadObjectId = getAadObjectId(activity);

  const fromId = getFromId(activity);

  const conversationId = activity?.conversation?.id ?? null;

  const serviceUrl = activity?.serviceUrl ?? null;

  if (!tenantId) {
    return activityIncomplete(activity);
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    return orgNotConnected(activity);
  }

  if (!aadObjectId || !fromId || !conversationId || !serviceUrl) {
    return activityIncomplete(activity);
  }

  const user = await getTeamsUserForOrganization({
    aadObjectId,
    organizationId: org.id,
  });

  if (!user) {
    const locale = botLocale({ organization: org });

    return [
      botText(locale, "teamsConnectNotLinked"),
      `${botText(locale, "teamsIdCompany")}: ${tenantId}`,
      `${botText(locale, "teamsIdMicrosoft")}: ${aadObjectId}`,
    ].join("<br>");
  }

  const assistant = await getAssistantById(user.assistant_id);

  await assertAssistantMatchesOrganization(assistant, org.id);

  await connectPersonalChat({
    activity,
    org,
    assistant,
    userId: user.id,
  });

  await updateUser(user.id, {
    teamsFromId: fromId,
  }).catch(() => {});

  return botText(botLocale({ organization: org, user }), "teamsConnected");
}

/**
 * Liga a conta do Teams de quem escreve. O email que conta é o que a Microsoft
 * confirma, nunca o escrito no comando: assim ninguém fica com a conta de
 * outra pessoa só por saber o email dela.
 */
async function cmdRegister(activity) {
  const tenantId = getTenantId(activity);

  const aadObjectId = getAadObjectId(activity);

  const fromId = getFromId(activity);

  const conversationId = activity?.conversation?.id ?? null;

  const serviceUrl = activity?.serviceUrl ?? null;

  if (!tenantId) {
    return activityIncomplete(activity);
  }

  if (!aadObjectId || !fromId) {
    return activityIncomplete(activity);
  }

  if (!conversationId || !serviceUrl) {
    return activityIncomplete(activity);
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    return orgNotConnected(activity);
  }

  /*
   * Already linked Teams account.
   */
  const existingByAad = await getUserByAadObjectId(aadObjectId);

  if (existingByAad) {
    if (!userBelongsToOrganization(existingByAad, org.id)) {
      return botText(botLocale({ organization: org }), "teamsLinkedElsewhere");
    }

    const assistant = await getAssistantById(existingByAad.assistant_id);

    await assertAssistantMatchesOrganization(assistant, org.id);

    await connectPersonalChat({
      activity,
      org,
      assistant,
      userId: existingByAad.id,
    });

    await updateUser(existingByAad.id, {
      teamsFromId: fromId,
    }).catch(() => {});

    return botText(
      botLocale({ organization: org, user: existingByAad }),
      "teamsRegistered",
    );
  }

  const locale = botLocale({ organization: org });

  if (getConversationType(activity) !== "personal") {
    return botText(locale, "teamsRegisterPersonalOnly");
  }

  const user = await resolveUnknownTeamsUser(activity, org);

  return botText(locale, user ? "teamsRegistered" : "teamsNotRegistered");
}

async function cmdReconnect(args, activity) {
  const tenantId = getTenantId(activity);

  const aadObjectId = getAadObjectId(activity);

  const fromId = getFromId(activity);

  const conversationId = activity?.conversation?.id ?? null;

  const serviceUrl = activity?.serviceUrl ?? null;

  const email = Array.isArray(args)
    ? (args[0] || "").trim()
    : String(args || "").trim();

  if (!tenantId) {
    return activityIncomplete(activity);
  }

  if (!email) {
    return botText(await replyLocale(activity), "teamsReconnectUsage");
  }

  if (!aadObjectId || !fromId) {
    return activityIncomplete(activity);
  }

  if (!conversationId || !serviceUrl) {
    return activityIncomplete(activity);
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    return orgNotConnected(activity);
  }

  const locale = botLocale({ organization: org });

  let userRef;

  try {
    userRef = await getUserByEmail(email, tenantId);
  } catch (error) {
    if (error.code === "AMBIGUOUS_EMAIL_TENANT") {
      return botText(locale, "teamsReconnectDuplicate");
    }

    throw error;
  }

  const userId = typeof userRef === "object" ? userRef?.id : userRef;

  if (!userId) {
    return botText(locale, "teamsReconnectNotFound", { email });
  }

  const fullUser = await getUserById(userId);

  if (!userBelongsToOrganization(fullUser, org.id)) {
    return botText(locale, "teamsReconnectOtherOrg");
  }

  const alreadyLinked = await getUserByAadObjectId(aadObjectId);

  if (!alreadyLinked || String(alreadyLinked.id) !== String(userId)) {
    return botText(locale, "teamsReconnectNotAllowed");
  }

  const assistant = await getAssistantById(fullUser.assistant_id);

  await assertAssistantMatchesOrganization(assistant, org.id);

  await updateUser(userId, {
    teamsAadObjectId: aadObjectId,

    teamsFromId: fromId,
  });

  await connectPersonalChat({
    activity,
    org,
    assistant,
    userId,
  });

  return botText(
    botLocale({ organization: org, user: fullUser }),
    "teamsReconnected",
    { email },
  );
}

/** Texto com que o bot responde a um comando. */
export async function runCommand(cmd, activity) {
  switch (cmd.command) {
    case "help":
      return botText(await replyLocale(activity), "teamsHelp");

    case "status":
      return botText(await replyLocale(activity), "teamsStatus");

    case "whoami":
      return await cmdWhoAmI(activity);

    case "connect":
      return await cmdConnect(activity);

    case "register":
      return await cmdRegister(activity);

    case "reconnect":
      return await cmdReconnect(cmd.args, activity);

    case "send":
      return botText(await replyLocale(activity), "teamsWelcome");

    default:
      return botText(await replyLocale(activity), "teamsUnknownCommand", {
        command: `--${cmd.command}`,
      });
  }
}
