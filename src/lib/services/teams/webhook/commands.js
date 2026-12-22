import { getAssistantById } from "@/lib/repos/assistants/assistants.repo";
import { getOrganizationByTeamsTenantId } from "@/lib/repos/organizations/organizations.repo";
import {
  getUserByAadObjectId,
  getUserByEmail,
  getUserById,
  updateUser,
} from "@/lib/repos/users/user.repo";
import {
  getAadObjectId,
  getFromId,
  getTenantId,
} from "@/lib/teams/activity";
import {
  assertAssistantMatchesOrganization,
  connectPersonalChat,
  getTeamsUserForOrganization,
  userBelongsToOrganization,
} from "@/lib/services/teams/webhook/teamsUser";

async function cmdWhoAmI(activity) {
  const tenantId = getTenantId(activity);

  const aadObjectId = getAadObjectId(activity);

  const fromId = getFromId(activity);

  return [
    `Tenant ID: ${tenantId || "-"}`,
    `From Id: ${fromId || "-"}`,
    `Aad Object Id: ${aadObjectId || "-"}`,
  ].join("<br>");
}

async function cmdConnect(activity) {
  const tenantId = getTenantId(activity);

  const aadObjectId = getAadObjectId(activity);

  const fromId = getFromId(activity);

  const conversationId = activity?.conversation?.id ?? null;

  const serviceUrl = activity?.serviceUrl ?? null;

  if (!tenantId) {
    return "The Tenant Id couldn't be detected. Please try again or contact support.";
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    return "Your organization isn't registered in MyDigitalBot.com. Ask your admin or register it first.";
  }

  if (!aadObjectId || !fromId || !conversationId || !serviceUrl) {
    return [
      "I'm missing required data to connect your account",
      `AAD Object ID: ${aadObjectId || "-"}`,
      `Teams User ID: ${fromId || "-"}`,
      `Conversation ID: ${conversationId || "-"}`,
      `ServiceUrl: ${serviceUrl || "-"}`,
    ].join("<br>");
  }

  const user = await getTeamsUserForOrganization({
    aadObjectId,
    organizationId: org.id,
  });

  if (!user) {
    return [
      "You're not linked to a MyDigitalBot user in this organization.",
      "Send this to your admin so they can check the account:",
      `Tenant ID: ${tenantId}`,
      `AAD Object ID: ${aadObjectId}`,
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

  return "Connected! You can now use the bot normally";
}

async function cmdCreateUser(args, activity) {
  const tenantId = getTenantId(activity);

  const aadObjectId = getAadObjectId(activity);

  const fromId = getFromId(activity);

  const conversationId = activity?.conversation?.id ?? null;

  const serviceUrl = activity?.serviceUrl ?? null;

  const email = Array.isArray(args)
    ? (args[0] || "").trim()
    : String(args || "").trim();

  if (!tenantId) {
    return "Couldn't read the Tenant ID from this message.";
  }

  if (!email) {
    return "Usage: --register email@example.com";
  }

  if (!aadObjectId || !fromId) {
    return "I don't have access to your Teams IDs right now.";
  }

  if (!conversationId || !serviceUrl) {
    return "Missing conversationId/serviceUrl. Try again in a 1:1 chat.";
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    return "Your organization isn't registered in MyDigitalBot.com. Ask your admin.";
  }

  /*
   * Already linked Teams account.
   */
  const existingByAad = await getUserByAadObjectId(aadObjectId);

  if (existingByAad) {
    if (!userBelongsToOrganization(existingByAad, org.id)) {
      return (
        "This Teams account is already linked " +
        "to a user in another organization. " +
        "Ask your administrator to correct the link."
      );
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

    return (
      "Obrigado por se registar na MyDigitalBot.<br>" +
      "Agora poderás receber comunicações da Empresa e " +
      "interagir com o teu Assistente Virtual."
    );
  }

  /*
   * Existing DB account.
   */
  let userRefByEmail = null;

  try {
    userRefByEmail = await getUserByEmail(email, tenantId);
  } catch (error) {
    if (error.code === "AMBIGUOUS_EMAIL_TENANT") {
      return (
        `Este email: ${email} já existe em duplicado ` +
        "na aplicação, por favor pede ao administrador " +
        "para remover os duplicados."
      );
    }

    throw error;
  }

  const userIdByEmail =
    typeof userRefByEmail === "object" ? userRefByEmail?.id : userRefByEmail;

  if (userIdByEmail) {
    const fullUser = await getUserById(userIdByEmail);

    if (!userBelongsToOrganization(fullUser, org.id)) {
      return (
        "The email belongs to a user in another organization. " +
        "Ask your administrator to correct the account."
      );
    }

    const assistant = await getAssistantById(fullUser.assistant_id);

    await assertAssistantMatchesOrganization(assistant, org.id);

    /*
     * Security:
     *
     * Don't allow somebody to claim another
     * existing account just by knowing its email.
     */
    const alreadyLinked = await getUserByAadObjectId(aadObjectId);

    if (!alreadyLinked || Number(alreadyLinked.id) !== Number(userIdByEmail)) {
      return (
        "For security, an existing account can only be connected after " +
        "an administrator has linked this Teams identity to it."
      );
    }

    await updateUser(userIdByEmail, {
      teamsAadObjectId: aadObjectId,

      teamsFromId: fromId,
    });

    await connectPersonalChat({
      activity,
      org,
      assistant,
      userId: userIdByEmail,
    });

    return (
      `Conta encontrada para ${email}. ` + "Teams ligado e conversa conectada."
    );
  }

  /*
   * Do NOT create arbitrary users through
   * the public Teams bot.
   */
  return (
    "No pre-provisioned account was found. Ask an administrator to " +
    "create the account and link this Teams identity before registering."
  );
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
    return "Couldn't read the Tenant ID from this message.";
  }

  if (!email) {
    return "Usage: --reconnect email@example.com";
  }

  if (!aadObjectId || !fromId) {
    return "I don't have access to your Teams IDs right now.";
  }

  if (!conversationId || !serviceUrl) {
    return "Missing conversationId/serviceUrl. Try again in a 1:1 chat.";
  }

  const org = await getOrganizationByTeamsTenantId(tenantId);

  if (!org) {
    return "Your organization isn't registered in MyDigitalBot.com.";
  }

  let userRef;

  try {
    userRef = await getUserByEmail(email, tenantId);
  } catch (error) {
    if (error.code === "AMBIGUOUS_EMAIL_TENANT") {
      return "That email exists multiple times in this tenant. Ask your admin to fix duplicates.";
    }

    throw error;
  }

  const userId = typeof userRef === "object" ? userRef?.id : userRef;

  if (!userId) {
    return `No user found for ${email} in this tenant.`;
  }

  const fullUser = await getUserById(userId);

  if (!userBelongsToOrganization(fullUser, org.id)) {
    return (
      "The selected user does not belong to this organization. " +
      "Ask your administrator to correct the account."
    );
  }

  const alreadyLinked = await getUserByAadObjectId(aadObjectId);

  if (!alreadyLinked || String(alreadyLinked.id) !== String(userId)) {
    return (
      "For security, an administrator must link this Teams identity " +
      "to the requested account before reconnecting it."
    );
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

  return `Linked Teams to ${email} and connected this conversation.`;
}

/** Texto com que o bot responde a um comando. */
export async function runCommand(cmd, activity) {
  switch (cmd.command) {
    case "help":
      return `--help: Lista de Comandos<br>--status: Verificar o estado do MyDigitalBot<br>--whoami: Mostra os teus IDs do Teams<br>--assistentes: Trocar de assistente<br>--reconnect: Voltar a ligar ao banco de dados<br>--register email@example.com: Registo na MyDigitalBot, escrevendo o comando e de seguida o endereço de e-mail`;

    case "status":
      return "Bot is active";

    case "whoami":
      return await cmdWhoAmI(activity);

    case "connect":
      return await cmdConnect(activity);

    case "register":
      return await cmdCreateUser(cmd.args, activity);

    case "reconnect":
      return await cmdReconnect(cmd.args, activity);

    case "send":
      return `Bem-vindo à aplicação MyDigitalBot.<br>Para começares a usar a aplicação, regista-te escrevendo --register e depois o teu email.<br>Exemplo: --register nome@email.pt<br>Para mais opções, escreve --help`;

    default:
      return `Comando desconhecido: ${cmd.command}<br>Tenta --help`;
  }
}
