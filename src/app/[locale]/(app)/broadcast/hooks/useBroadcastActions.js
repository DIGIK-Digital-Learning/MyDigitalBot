"use client";

import { useRef, useState } from "react";

import { dateLocale } from "@/i18n/dateLocale";
import { translateServerMessage } from "@/lib/i18n/translateServerMessage";

import {
  scheduleBroadcast,
  sendBroadcastNow,
  sendReadChain,
  sendToTeamsGroups,
} from "../lib/broadcast.api";
import {
  buildBroadcastPayload,
  buildChainPayload,
  buildGroupPayload,
  composerQuestionPayload,
} from "../lib/broadcastPayloads.helpers";
import {
  formatBroadcastResultMessage,
  getBroadcastCounts,
  getFailedRecipients,
  groupResultSummary,
} from "../lib/broadcastResults.helpers";
import {
  groupMessageIssue,
  hasInvalidDestination,
  normalizeTrackedLinks,
} from "../lib/composer.helpers";
import useSendProgress from "./useSendProgress";
import useBroadcastAlerts from "./useBroadcastAlerts";

/*
 * Enviar e agendar: a colaboradores, em sequência ou a grupos do Teams. Cada
 * caminho valida, faz o pedido e mostra o resultado; quem confirma é o passo
 * «Rever» (#353). handleSend e handleSchedule devolvem true se saiu.
 */
export default function useBroadcastActions({
  orgId,
  userId,
  translation,
  locale,
  showAlert,
  promptPlanLimit,
  reloadPlanUsage,
  channel,
  messageType,
  chain,
  chainValid,
  content,
  links,
  imageUrls,
  selectedUsers,
  groups,
  schedule,
  validity,
  onSent,
}) {
  const { isSurveyMode, isQuizMode, isOpenQuestionMode } = messageType;
  const { chainMode, chainSteps, readChainsFeatureEnabled } = chain;
  const { isWhatsapp, composerMessage, composerFiles, composerTrackedLinks } =
    content;
  const { normalizedTrackedLinks, trackedLinksValid } = links;
  const { isGroupAudience, selectedGroups, teamsGroups } = groups;
  const { deliveryMode, setDeliveryMode, scheduledFor, browserTimeZone } =
    schedule;
  const { quizValid, surveyValid, openQuestionValid, hasManualContent } =
    validity;

  const [sending, setSending] = useState(false);
  const busy = useRef(false);

  /*
   * `sending` dura até se fechar o alerta com o resultado (o botão fica
   * desativado); `sendProgress.waiting` só até o servidor responder (a
   * faixa e o ecrã bloqueado).
   */
  const sendProgress = useSendProgress();

  const {
    showScheduledLimitAlert,
    showContentLimitAlert,
  } = useBroadcastAlerts({
    translation,
    locale,
    showAlert,
    promptPlanLimit,
    reloadPlanUsage,
    channel,
    chainMode,
    chainSteps,
  });

  function messagePayload() {
    return buildBroadcastPayload({
      channel,
      orgId,
      question: composerQuestionPayload(messageType),
      message: composerMessage,
      imageUrls,
      files: composerFiles,
      trackedLinks: normalizedTrackedLinks,
      chosen: selectedUsers,
    });
  }

  function chainPayload() {
    return buildChainPayload({
      orgId,
      createdByUserId: userId || null,
      channel,
      chosen: selectedUsers,
      chainSteps,
    });
  }

  function groupPayload() {
    return buildGroupPayload({
      orgId,
      selectedGroups,
      message: composerMessage,
      files: composerFiles,
      imageUrls,
    });
  }

  function resultMessage({ action, counts, note, data }) {
    return formatBroadcastResultMessage({
      channel,
      action,
      ok: counts.ok,
      failed: counts.failed,
      note: translateServerMessage(note, locale),
      failedRecipients: getFailedRecipients(
        data,
        selectedUsers,
        channel,
        translation,
        locale,
      ),
      translation,
    });
  }

  async function validateTrackedDestinationsBeforeAction() {
    const linksToCheck = chainMode
      ? chainSteps.flatMap((step) => normalizeTrackedLinks(step.trackedLinks))
      : normalizedTrackedLinks;
    if (hasInvalidDestination(linksToCheck)) {
      await showAlert({
        title: translation("Common.error"),
        message: translation("Broadcast.destinationUrlInvalid"),
        tone: "danger",
      });
      return false;
    }
    return true;
  }

  async function validateContentBeforeAction(action) {
    if (isSurveyMode) {
      if (surveyValid) return true;

      await showAlert({
        title: translation("Broadcast.alerts.surveyInvalid.title"),
        message: translation("Broadcast.alerts.surveyInvalid.message"),
        tone: "warning",
      });

      return false;
    }

    if (isOpenQuestionMode) {
      if (openQuestionValid) return true;
      await showAlert({
        title: translation("Broadcast.alerts.openQuestionInvalid.title"),
        message: translation("Broadcast.alerts.openQuestionInvalid.message"),
        tone: "warning",
      });
      return false;
    }

    if (isQuizMode) {
      if (quizValid) return true;

      await showAlert({
        title: translation("Broadcast.alerts.quizInvalid.title"),
        message: translation("Broadcast.alerts.quizInvalid.message"),
        tone: "warning",
      });

      return false;
    }

    if (!hasManualContent && !chainMode) {
      await showAlert({
        title: translation("Broadcast.alerts.contentMissing.title"),
        message:
          action === "schedule"
            ? translation("Broadcast.alerts.contentMissing.scheduleMessage")
            : translation("Broadcast.alerts.contentMissing.sendMessage"),
        tone: "warning",
      });

      return false;
    }

    return true;
  }

  /* Antes de enviar uma sequência: a funcionalidade ligada e os passos completos. */
  async function validateChain(incompleteMessageKey) {
    if (!readChainsFeatureEnabled) {
      await showAlert({
        title: translation("Broadcast.feedback.chainDisabled.title"),
        message: translation("Broadcast.feedback.chainDisabled.message"),
        tone: "warning",
      });
      return false;
    }

    if (!chainValid) {
      await showAlert({
        title: translation("Broadcast.feedback.chainIncomplete.title"),
        message: translation(incompleteMessageKey),
        tone: "warning",
      });
      return false;
    }

    return true;
  }

  /* Fora das perguntas, os links têm de estar completos. */
  async function validateMessageLinks() {
    if (
      !isSurveyMode &&
      !isQuizMode &&
      !isOpenQuestionMode &&
      !trackedLinksValid
    ) {
      await showAlert({
        title: translation("Broadcast.feedback.invalidLinks.title"),
        message: translation("Broadcast.feedback.invalidLinks.message"),
        tone: "warning",
      });
      return false;
    }
    return true;
  }

  /* =========================================================
     GRUPOS DO TEAMS (#166)
     ========================================================= */

  async function validateGroupBroadcast(action) {
    if (!selectedGroups.size) {
      await showAlert({
        title: translation("Broadcast.groups.tabGroups"),
        message: translation("Broadcast.groups.chooseGroups"),
        tone: "warning",
      });
      return false;
    }

    if (!(await validateContentBeforeAction(action))) return false;

    const issue = groupMessageIssue({
      message: composerMessage,
      trackedLinks: composerTrackedLinks,
    });

    if (issue) {
      await showAlert({
        title: translation(`Broadcast.groups.${issue}.title`),
        message: translation(`Broadcast.groups.${issue}.message`),
        tone: "warning",
      });
      return false;
    }

    return true;
  }

  async function sendToGroups() {
    if (!(await validateGroupBroadcast("send"))) return false;

    setSending(true);

    try {
      const { ok, data } = await sendToTeamsGroups(groupPayload());

      if (await showContentLimitAlert(data)) return false;
      if (!ok) throw new Error(data?.error || translation("Common.error"));

      const summary = groupResultSummary(data, teamsGroups, translation, locale);

      await showAlert({
        title: translation(
          summary.failed
            ? "Broadcast.groups.sent.titleWithIssues"
            : "Broadcast.groups.sent.title",
        ),
        message: summary.message,
        tone: summary.failed ? "warning" : "success",
      });

      return summary.ok > 0;
    } catch (err) {
      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });

      return false;
    } finally {
      setSending(false);
      reloadPlanUsage();
    }
  }

  async function scheduleToGroups(scheduledDate) {
    if (!(await validateGroupBroadcast("schedule"))) return false;

    const date = scheduledDate.toLocaleString(dateLocale(locale));

    setSending(true);

    try {
      const { ok, data } = await scheduleBroadcast(fetch, {
        orgId,
        channel: "teams",
        scheduledFor: scheduledDate.toISOString(),
        timezone: browserTimeZone,
        payload: groupPayload(),
      });

      if (await showScheduledLimitAlert(data)) return false;
      if (await showContentLimitAlert(data)) return false;
      if (!ok) throw new Error(data?.error || translation("Common.error"));

      await showAlert({
        title: translation("Broadcast.groups.scheduled.title"),
        message: translation("Broadcast.groups.scheduled.message", {
          count: selectedGroups.size,
          date,
        }),
        tone: "success",
      });

      setDeliveryMode("now");
      return true;
    } catch (err) {
      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });

      return false;
    } finally {
      setSending(false);
      reloadPlanUsage();
    }
  }

  /* =========================================================
     ENVIAR AGORA
     ========================================================= */

  async function sendChain() {
    if (!(await validateChain("Broadcast.feedback.chainIncomplete.message"))) {
      return false;
    }

    setSending(true);

    try {
      const { ok, data } = await sendReadChain(
        sendProgress.sendRequest,
        chainPayload(),
      );

      if (await showContentLimitAlert(data)) return false;
      if (!ok) {
        throw new Error(
          data?.error || translation("Broadcast.feedback.chainSendFailed"),
        );
      }

      const counts = getBroadcastCounts(data, selectedUsers.length);

      await showAlert({
        title:
          counts.failed > 0
            ? translation("Broadcast.feedback.titles.chainStartedIssues")
            : translation("Broadcast.feedback.titles.chainStarted"),
        message: resultMessage({
          action: "started",
          counts,
          data,
          note:
            data?.note ||
            (isWhatsapp
              ? translation("Broadcast.feedback.notes.chainWhatsapp")
              : translation("Broadcast.feedback.notes.chainTeams")),
        }),
        tone: counts.failed > 0 ? "warning" : "success",
      });

      return counts.ok > 0;
    } catch (err) {
      console.error("[Broadcast] handleSend chain error:", err);

      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });

      return false;
    } finally {
      setSending(false);
      reloadPlanUsage();
    }
  }

  async function handleSend() {
    if (isGroupAudience) {
      return sendToGroups();
    }

    if (!(await validateTrackedDestinationsBeforeAction())) return false;
    if (!selectedUsers.length) {
      await showAlert({
        title: translation("Broadcast.feedback.chooseRecipients"),
        message: translation("Broadcast.chooseRecipients"),
        tone: "warning",
      });
      return false;
    }

    if (chainMode) {
      return sendChain();
    }

    if (!(await validateContentBeforeAction("send"))) return false;
    if (!(await validateMessageLinks())) return false;

    setSending(true);

    try {
      const { ok, data } = await sendBroadcastNow(
        sendProgress.sendRequest,
        channel,
        messagePayload(),
      );

      if (!ok) {
        console.error("Broadcast send error", data);

        if (await showContentLimitAlert(data)) return false;

        await showAlert({
          title: translation("Common.error"),
          message:
            typeof data === "object" && data?.error
              ? data.error
              : translation("Common.error"),
          tone: "danger",
        });

        return false;
      }

      const counts = getBroadcastCounts(data, selectedUsers.length);

      await showAlert({
        title:
          counts.failed > 0
            ? translation("Broadcast.feedback.titles.sentIssues")
            : translation("Broadcast.feedback.titles.sent"),
        message: resultMessage({
          action: "sent",
          counts,
          data,
          note: data?.note || null,
        }),
        tone: counts.failed > 0 ? "warning" : "success",
      });

      return counts.ok > 0;
    } catch (err) {
      console.error("[Broadcast] handleSend error:", err);

      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });

      return false;
    } finally {
      setSending(false);
      reloadPlanUsage();
    }
  }

  /* =========================================================
     AGENDAR
     ========================================================= */

  async function scheduleChain(scheduledDate) {
    if (
      !(await validateChain(
        "Broadcast.feedback.chainIncomplete.scheduledMessage",
      ))
    ) {
      return false;
    }

    setSending(true);

    try {
      const { ok, data } = await sendReadChain(sendProgress.sendRequest, {
        ...chainPayload(),
        scheduledFor: scheduledDate.toISOString(),
        timezone: browserTimeZone,
      });

      if (await showContentLimitAlert(data)) return false;
      if (!ok) {
        throw new Error(
          data?.error || translation("Broadcast.feedback.chainScheduleFailed"),
        );
      }

      const counts = getBroadcastCounts(data, selectedUsers.length);

      await showAlert({
        title:
          counts.failed > 0
            ? translation("Broadcast.feedback.titles.chainScheduledIssues")
            : translation("Broadcast.feedback.titles.chainScheduled"),
        message: resultMessage({
          action: "scheduled",
          counts,
          data,
          note:
            data?.note || translation("Broadcast.feedback.notes.chainScheduled"),
        }),
        tone: counts.failed > 0 ? "warning" : "success",
      });

      setDeliveryMode("now");
      return counts.ok > 0;
    } catch (err) {
      console.error("[Broadcast] handleSchedule chain error:", err);

      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });

      return false;
    } finally {
      setSending(false);
      reloadPlanUsage();
    }
  }

  async function handleSchedule() {
    if (!(await validateTrackedDestinationsBeforeAction())) return false;
    if (!isGroupAudience && !selectedUsers.length) {
      await showAlert({
        title: translation("Broadcast.feedback.chooseRecipients"),
        message: translation("Broadcast.chooseRecipients"),
        tone: "warning",
      });
      return false;
    }

    if (!scheduledFor || Number.isNaN(scheduledFor.getTime())) {
      await showAlert({
        title: translation("Broadcast.feedback.chooseDateTime.title"),
        message: translation("Broadcast.feedback.chooseDateTime.message"),
        tone: "warning",
      });
      return false;
    }

    const scheduledDate = new Date(scheduledFor);

    if (scheduledDate.getTime() <= Date.now()) {
      await showAlert({
        title: translation("Broadcast.feedback.pastDate.title"),
        message: translation("Broadcast.feedback.pastDate.message"),
        tone: "warning",
      });
      return false;
    }

    if (isGroupAudience) {
      return scheduleToGroups(scheduledDate);
    }

    if (chainMode) {
      return scheduleChain(scheduledDate);
    }

    if (!(await validateContentBeforeAction("schedule"))) return false;
    if (!(await validateMessageLinks())) return false;

    setSending(true);

    try {
      const { ok, data } = await scheduleBroadcast(sendProgress.sendRequest, {
        orgId,
        createdByUserId: userId || null,
        channel,
        scheduledFor: scheduledDate.toISOString(),
        timezone: browserTimeZone,
        payload: messagePayload(),
        recipientCount: selectedUsers.length,
      });

      if (!ok) {
        console.error("Schedule broadcast error", data);

        if (await showScheduledLimitAlert(data)) return false;
        if (await showContentLimitAlert(data)) return false;

        await showAlert({
          title: translation("Common.error"),
          message: data?.error || translation("Common.error"),
          tone: "danger",
        });

        return false;
      }

      const counts = getBroadcastCounts(data, selectedUsers.length);

      await showAlert({
        title:
          counts.failed > 0
            ? translation("Broadcast.feedback.titles.scheduledIssues")
            : translation("Broadcast.feedback.titles.scheduled"),
        message: resultMessage({
          action: "scheduled",
          counts,
          data,
          note: translation("Broadcast.feedback.notes.scheduled"),
        }),
        tone: counts.failed > 0 ? "warning" : "success",
      });

      setDeliveryMode("now");
      return counts.ok > 0;
    } catch (err) {
      console.error(err);

      await showAlert({
        title: translation("Common.error"),
        message: err.message,
        tone: "danger",
      });

      return false;
    } finally {
      setSending(false);
      reloadPlanUsage();
    }
  }

  /*
   * O botão do passo «Rever». O cadeado fecha no primeiro clique, antes de
   * qualquer pedido: um duplo clique não envia duas vezes (#353).
   */
  async function submit() {
    if (busy.current) return;
    busy.current = true;

    try {
      const sent = await (deliveryMode === "schedule"
        ? handleSchedule()
        : handleSend());

      if (sent) onSent();
    } finally {
      busy.current = false;
    }
  }

  return {
    sending,
    sendWaiting: sendProgress.waiting,
    submit,
  };
}
