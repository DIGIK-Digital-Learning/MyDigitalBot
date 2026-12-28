"use client";

import { dateLocale } from "@/i18n/dateLocale";
import { WHATSAPP_FILE_NOT_SUPPORTED } from "@/lib/uploads/broadcastMedia";
import {
  TEAMS_NOT_CONNECTED,
  WHATSAPP_NOT_CONNECTED,
} from "@/lib/whatsapp/channel";

import {
  formatDailyResetTime,
  getChannelLabel,
  getRecipientLabel,
} from "../lib/broadcastResults.helpers";

/*
 * Avisos e confirmações do envio: «tens a certeza?» antes de enviar ou
 * agendar, e os avisos dos limites do plano que o servidor devolve.
 */
export default function useBroadcastAlerts({
  translation,
  locale,
  showAlert,
  confirm,
  promptPlanLimit,
  reloadPlanUsage,
  channel,
  chainMode,
  chainSteps,
  selectedCount,
}) {
  async function confirmSendAction({ isChain = false } = {}) {
    const recipientLabel = getRecipientLabel(selectedCount, translation);
    const channelLabel = getChannelLabel(channel);

    if (isChain) {
      return confirm({
        title: translation("Broadcast.confirmSend.isChain.title"),
        message: translation("Broadcast.confirmSend.isChain.message", {
          recipientLabel,
        }),
        confirmText: translation("Broadcast.confirmSend.isChain.confirm"),
        cancelText: translation("Broadcast.confirmSend.isChain.cancel"),
      });
    }

    return confirm({
      title: translation("Broadcast.confirmSend.title"),
      message: translation("Broadcast.confirmSend.message", {
        channelLabel,
        recipientLabel,
      }),
      confirmText: translation("Broadcast.confirmSend.confirm"),
      cancelText: translation("Broadcast.confirmSend.cancel"),
    });
  }

  async function confirmScheduleAction({
    scheduledDate,
    isChain = false,
  } = {}) {
    const recipientLabel = getRecipientLabel(selectedCount, translation);
    const channelLabel = getChannelLabel(channel);
    const formattedDate = scheduledDate.toLocaleString(dateLocale(locale));

    if (isChain) {
      return confirm({
        title: translation("Broadcast.confirmSchedule.isChain.title"),
        message: translation("Broadcast.confirmSchedule.isChain.message", {
          recipientLabel,
          formattedDate,
        }),
        confirmText: translation("Broadcast.confirmSchedule.isChain.confirm"),
        cancelText: translation("Broadcast.confirmSchedule.isChain.cancel"),
      });
    }

    return confirm({
      title: translation("Broadcast.confirmSchedule.title"),
      message: translation("Broadcast.confirmSchedule.message", {
        channelLabel,
        recipientLabel,
        formattedDate,
      }),
      confirmText: translation("Broadcast.confirmSchedule.confirm"),
      cancelText: translation("Broadcast.confirmSchedule.cancel"),
    });
  }

  /*
   * Limite de mensagens agendadas do plano (#186): aviso simples, só com OK.
   * Devolve true se era esse o erro, para quem chama não mostrar outro aviso.
   */
  async function showScheduledLimitAlert(data) {
    if (data?.code !== "SCHEDULED_LIMIT_REACHED") return false;

    await showAlert({
      title: translation("Plans.limits.scheduledTitle"),
      message: translation("Plans.limits.scheduled", { limit: data.limit }),
      tone: "warning",
    });
    return true;
  }

  /*
   * Conteúdo acima dos limites do plano (#187), recusado pelo servidor:
   * aviso simples, só com OK. Numa corrente diz qual é o passo. Devolve true
   * se era esse o erro, para quem chama não mostrar outro aviso.
   */
  async function showContentLimitAlert(data) {
    /* A Demo terminou (#209): aviso com "Ativar plano". */
    if (data?.code === "PLAN_EXPIRED") return promptPlanLimit(data);

    /* Canal ainda por ligar (#301). */
    if (
      data?.code === WHATSAPP_NOT_CONNECTED ||
      data?.code === TEAMS_NOT_CONNECTED
    ) {
      const which = data.code === TEAMS_NOT_CONNECTED ? "Teams" : "Whatsapp";
      await showAlert({
        title: translation(`ChannelPending.errorTitle${which}`),
        message: translation(`ChannelPending.errorMessage${which}`),
        tone: "warning",
      });
      return true;
    }

    /* Vídeo ou documento no WhatsApp (#338). */
    if (data?.code === WHATSAPP_FILE_NOT_SUPPORTED) {
      const message = translation(
        "Broadcast.composer.whatsappFileNotSupported",
        { name: data.file },
      );
      await showAlert({
        title: translation("Common.error"),
        message: data.step
          ? `${translation("Plans.limits.inStep", { step: data.step })} ${message}`
          : message,
        tone: "warning",
      });
      return true;
    }

    /*
     * Limite diário de envios (#188): o servidor diz quantos sobram e quando
     * o contador volta a 0. Os números do ecrã acompanham.
     */
    /* Links rastreados do plano (#189): é preciso eliminar para criar. */
    if (data?.code === "TRACKED_LINKS_LIMIT_REACHED") {
      reloadPlanUsage();
      await showAlert({
        title: translation("Plans.limits.trackedLinksTitle"),
        message: translation("Plans.limits.trackedLinksFull", {
          limit: data.limit,
        }),
        tone: "warning",
      });
      return true;
    }

    if (data?.code === "DAILY_LIMIT_REACHED") {
      reloadPlanUsage();
      const time = formatDailyResetTime(data.resetsAt, locale);
      const channelName = getChannelLabel(data.channel || channel);

      await showAlert({
        title: translation("Plans.limits.dailyTitle"),
        message:
          chainMode && data.remaining > 0
            ? translation("Plans.limits.dailyChain", {
                steps: chainSteps.length,
                remaining: data.remaining,
                channel: channelName,
                time,
              })
            : translation("Plans.limits.daily", {
                limit: data.limit,
                channel: channelName,
                time,
              }),
        tone: "warning",
      });
      return true;
    }

    const keys = {
      MESSAGE_TOO_LONG: "messageTooLong",
      TOO_MANY_FILES: "messageFiles",
      CHAIN_TOO_LONG: "chainTooLong",
    };
    const key = keys[data?.code];
    if (!key) return false;

    const message = translation(`Plans.limits.${key}`, { limit: data.limit });

    await showAlert({
      title: translation(`Plans.limits.${key}Title`),
      message: data.step
        ? `${translation("Plans.limits.inStep", { step: data.step })} ${message}`
        : message,
      tone: "warning",
    });
    return true;
  }

  return {
    confirmSendAction,
    confirmScheduleAction,
    showScheduledLimitAlert,
    showContentLimitAlert,
  };
}
