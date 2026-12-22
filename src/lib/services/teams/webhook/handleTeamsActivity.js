import { getConversationType } from "@/lib/teams/activity";
import { stripBotMention } from "@/lib/teams/mentions";
import {
  handleGroupInstallation,
  handleInstallationRemoved,
  handleUserInstallation,
} from "@/lib/services/teams/webhook/installations";
import { handleReadReceipt } from "@/lib/services/teams/webhook/readReceipt";
import { handleUserInteraction } from "@/lib/services/teams/webhook/userMessage";

/** Encaminha uma atividade do Teams já validada para quem a trata. */
export async function handleTeamsActivity(activity) {
  /*
   * Num grupo ou canal o texto traz a menção ao bot, que tem de sair antes
   * dos comandos e do assistente (#164).
   */
  if (
    activity.type === "message" &&
    typeof activity.text === "string" &&
    getConversationType(activity) !== "personal"
  ) {
    activity.text = stripBotMention(activity);
  }

  if (
    activity.type === "message" &&
    typeof activity.text === "string" &&
    activity.text.trim()
  ) {
    await handleUserInteraction(activity);
  }

  if (
    activity.type === "event" &&
    activity.name === "application/vnd.microsoft.readReceipt"
  ) {
    await handleReadReceipt(activity);
  }

  if (activity.type === "installationUpdate" && activity.action === "add") {
    const conversationType = getConversationType(activity);

    if (
      conversationType === "channel" ||
      conversationType === "groupChat" ||
      activity?.conversation?.isGroup === true
    ) {
      await handleGroupInstallation(activity);
    } else {
      await handleUserInstallation(activity);
    }
  }

  if (activity.type === "installationUpdate" && activity.action === "remove") {
    await handleInstallationRemoved(activity);
  }
}
