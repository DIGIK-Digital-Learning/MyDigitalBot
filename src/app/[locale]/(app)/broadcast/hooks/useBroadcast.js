"use client";

import { dateLocale } from "@/i18n/dateLocale";
import { useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import {
  channelNotConnectedBody,
  channelPendingTextKey,
  hasChannel,
} from "@/lib/whatsapp/channel";
import {
  isWhatsappImageTooLarge,
  whatsappUnsupportedFile,
} from "@/lib/uploads/broadcastMedia";
import { visibleMessageLength } from "@/lib/plans/messageLimits";
import {
  isQuizValid,
  isSurveyValid,
  normalizeOpenQuestion,
} from "@/lib/whatsapp/question";
import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";
import { useAlert } from "@/app/components/Alert/AlertProvider";
import usePlanLimits from "@/app/hooks/usePlanLimits";
import usePlanLimitPrompt from "@/app/hooks/usePlanLimitPrompt";

import { chainStepDelayValid } from "../lib/chainSteps.helpers";
import {
  chainStepHasContent,
  messageOverLimit,
  needsTextBesideLinks,
  trackedLinksAreValid,
} from "../lib/composer.helpers";
import {
  dailySendsStatus,
  isScheduledFull,
  planMessageLimits,
} from "../lib/sendLimits.helpers";
import useBroadcastRecipients from "./useBroadcastRecipients";
import useTeamsGroupsAudience from "./useTeamsGroupsAudience";
import useMessageType from "./useMessageType";
import useChainSteps from "./useChainSteps";
import useComposerContent from "./useComposerContent";
import useComposerAttachments from "./useComposerAttachments";
import useComposerLinks from "./useComposerLinks";
import useComposerTools from "./useComposerTools";
import useBroadcastSchedule from "./useBroadcastSchedule";
import useSendSteps from "./useSendSteps";
import useBroadcastActions from "./useBroadcastActions";

/*
 * Página «Enviar mensagem»: junta os hooks de cada assunto e calcula o que
 * depende de vários (se dá para enviar, o aviso do composer, os limites).
 */
export default function useBroadcast() {
  const { user } = useAuth();
  const { org } = useOrganization(user);
  const orgId = org?.id;

  /* Limites do plano e o gasto, para o contador das agendadas (#186). */
  const {
    limits: planLimits,
    usage: planUsage,
    dailySendsResetAt,
    reload: reloadPlanUsage,
  } = usePlanLimits(orgId);
  const promptPlanLimit = usePlanLimitPrompt();

  const locale = useLocale();
  const translation = useTranslations();
  const showAlert = useAlert();
  const { stopLoading } = useGlobalLoader();

  const editorRef = useRef(null);
  const [channel, setChannel] = useState("teams");
  const [activeToolPanel, setActiveToolPanel] = useState(null);

  const limits = planMessageLimits(planLimits);

  const messageType = useMessageType();
  const chain = useChainSteps({
    composeMode: messageType.composeMode,
    chainStepsLimit: limits.chainStepsLimit,
  });
  const recipients = useBroadcastRecipients({
    orgId,
    channel,
    translation,
    showAlert,
    stopLoading,
  });
  const content = useComposerContent({ channel, messageType, chain });
  const groups = useTeamsGroupsAudience({
    orgId,
    channel,
    composeMode: messageType.composeMode,
    chainMode: chain.chainMode,
    message: content.composerMessage,
    trackedLinks: content.composerTrackedLinks,
  });
  const schedule = useBroadcastSchedule({ locale, translation });

  const { chainMode, chainSteps } = chain;
  const { isWhatsapp, composerMessage, composerFiles, composerTrackedLinks } =
    content;
  const { isGroupAudience, chosenGroups } = groups;

  /* Canal à espera de ligação (#301): ver e preparar sim, enviar não. */
  const channelNotConnected = Boolean(org) && !hasChannel(org, channel);
  const channelPendingKey = channelNotConnected
    ? channelPendingTextKey(channelNotConnectedBody(channel, org).code)
    : null;

  const attachments = useComposerAttachments({
    orgId,
    channel,
    translation,
    showAlert,
    composerFiles,
    allFiles: content.allFiles,
    setComposerFiles: content.setComposerFiles,
    filesPerMessageLimit: limits.filesPerMessageLimit,
    fileSizeLimitMb: limits.fileSizeLimitMb,
    fileSizeLimitBytes: limits.fileSizeLimitBytes,
  });

  const linksPanel = {
    isOpen: activeToolPanel === "links",
    open: () => setActiveToolPanel("links"),
    toggle: () =>
      setActiveToolPanel((prev) => (prev === "links" ? null : "links")),
  };

  const links = useComposerLinks({
    orgId,
    content,
    editorRef,
    imageFiles: attachments.imageFiles,
    linksPanelOpen: linksPanel.isOpen,
    onLibraryChanged: reloadPlanUsage,
  });

  /*
   * Limites do conteúdo da mensagem (#187), calculados uma vez e usados em
   * todo o composer.
   */
  const composerMessageLength = visibleMessageLength(composerMessage);
  const composerFilesFull =
    limits.filesPerMessageLimit !== null &&
    composerFiles.length >= limits.filesPerMessageLimit;

  /* Numa corrente vê-se cada passo; fora dela, a mensagem do composer. */
  const composerContentOverLimit = chainMode
    ? chainSteps.some((step) => messageOverLimit(step.message, step.files, limits))
    : messageOverLimit(
        content.countsMessageChars ? composerMessage : "",
        composerFiles,
        limits,
      );

  const composerTools = useComposerTools({
    orgId,
    translation,
    editorRef,
    channel,
    messageType,
    chain,
    chainQuestionKind: content.chainQuestionKind,
    isGroupAudience,
    linkButtonAllowed: content.linkButtonAllowed,
    attachments,
    links,
    linksPanel,
    messageLimits: {
      length: composerMessageLength,
      charLimit: content.countsMessageChars ? limits.messageCharLimit : null,
      files: composerFiles.length,
      filesLimit: limits.filesPerMessageLimit,
      filesFull: composerFilesFull,
      filesFullHint:
        limits.filesPerMessageLimit !== null
          ? translation("Plans.limits.messageFiles", {
              limit: limits.filesPerMessageLimit,
            })
          : undefined,
    },
  });

  const sampleRecipient = recipients.selectedUsers[0] || null;
  const sampleName = isGroupAudience
    ? chosenGroups[0]?.name || translation("Broadcast.groups.groupFallback")
    : sampleRecipient?.name || translation("Broadcast.composer.contact");

  const previewTime = useMemo(
    () =>
      new Date().toLocaleTimeString(dateLocale(locale), {
        hour: "2-digit",
        minute: "2-digit",
      }),
    [locale],
  );

  const chainValid =
    !chainMode ||
    (chainSteps.length >= 2 &&
      chainSteps.length <= 10 &&
      chainSteps.every((step) => chainStepHasContent(step, isWhatsapp)) &&
      chainSteps.every((step) => trackedLinksAreValid(step.trackedLinks)) &&
      chainSteps.every(chainStepDelayValid));

  const hasManualContent =
    composerMessage.trim().length > 0 || composerFiles.length > 0;

  const { isSurveyMode, isQuizMode, isOpenQuestionMode } = messageType;

  const messageNeedsText =
    !isSurveyMode &&
    !isOpenQuestionMode &&
    !isQuizMode &&
    !content.chainQuestionKind &&
    needsTextBesideLinks({
      isWhatsapp,
      message: composerMessage,
      files: composerFiles,
      links: composerTrackedLinks,
    });

  /* Numa corrente, o aviso diz qual é o passo que só tem links. */
  const chainStepNeedingText = chainMode
    ? chainSteps.findIndex(
        (step) =>
          (step.kind || "message") === "message" &&
          needsTextBesideLinks({
            isWhatsapp,
            message: step.message,
            files: step.files || [],
            links: step.trackedLinks,
          }),
      )
    : -1;

  /*
   * Ficheiro que o WhatsApp não envia: um vídeo ou documento (#338), ou uma
   * imagem acima de 5 MB. Acontece quando se junta no Teams e depois se muda
   * de canal. Enviar fica desativado até o tirar.
   */
  const whatsappFiles =
    channel !== "whatsapp"
      ? []
      : chainMode
        ? chainSteps.flatMap((step) => step.files || [])
        : composerFiles;
  const unsupportedFile = whatsappUnsupportedFile(whatsappFiles);
  const whatsappImageTooLarge = whatsappFiles.find(isWhatsappImageTooLarge);

  const fileWarning = unsupportedFile
    ? translation("Broadcast.composer.whatsappFileNotSupported", {
        name: unsupportedFile.name,
      })
    : whatsappImageTooLarge
      ? translation("Broadcast.composer.whatsappImageTooLarge", {
          name: whatsappImageTooLarge.name,
        })
      : null;

  const dailySends = dailySendsStatus({
    planLimits,
    planUsage,
    dailySendsResetAt,
    channel,
    chainMode,
    chainStepsCount: chainSteps.length,
    locale,
    translation,
  });

  const composerWarning = fileWarning
    ? fileWarning
    : dailySends.warning
      ? dailySends.warning
      : chainStepNeedingText >= 0
        ? translation("Broadcast.composer.chainStepNeedsText", {
            step: chainStepNeedingText + 1,
          })
        : messageNeedsText
          ? translation("Broadcast.composer.linkNeedsText")
          : null;

  const quizValid = isQuizValid(messageType.quiz);
  const surveyValid = isSurveyValid(messageType.survey);
  const openQuestionValid = !normalizeOpenQuestion(messageType.openQuestion)
    .error;
  const { trackedLinksValid } = links;

  const contentValid = isSurveyMode
    ? surveyValid && trackedLinksValid
    : isOpenQuestionMode
      ? openQuestionValid && trackedLinksValid
      : isQuizMode
        ? quizValid && trackedLinksValid
        : chainMode
          ? chainValid
          : trackedLinksValid && hasManualContent && !messageNeedsText;

  /*
   * A mensagem está pronta: completa, dentro dos limites (#187) e só com
   * ficheiros que o canal envia. Com alguém escolhido, abre o passo «Rever».
   */
  const messageReady = contentValid && !composerContentOverLimit && !fileWarning;

  const selectedCount = isGroupAudience
    ? chosenGroups.length
    : recipients.selectedUsers.length;

  const steps = useSendSteps({
    typeChosen: messageType.composeMode !== null,
    messageReady,
    recipientsReady: selectedCount > 0,
  });

  const scheduledFull = isScheduledFull({
    deliveryMode: schedule.deliveryMode,
    chainMode,
    planLimits,
    planUsage,
  });

  const canSend =
    messageReady &&
    selectedCount > 0 &&
    !schedule.scheduleInvalid &&
    !scheduledFull &&
    !dailySends.full &&
    !channelNotConnected;

  const actions = useBroadcastActions({
    orgId,
    userId: user?.id,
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
    imageUrls: attachments.imageUrls,
    selectedUsers: recipients.selectedUsers,
    groups,
    schedule,
    validity: { quizValid, surveyValid, openQuestionValid, hasManualContent },
    /* Já saiu: volta ao princípio, com a mensagem e as pessoas por mudar. */
    onSent: () => steps.open("type"),
  });

  return {
    translation,
    orgId,
    channel,
    setChannel,
    channelPendingKey,
    planLimits,
    planUsage,
    limits,
    dailySends,
    scheduledFull,
    steps,
    selectedCount,
    canSend,
    composerWarning,
    fileWarning,
    activeToolPanel,
    sampleName,
    previewTime,
    messageType,
    chain,
    content,
    attachments,
    links,
    composerTools,
    recipients,
    groups,
    schedule,
    actions: {
      ...actions,
      submit: () => {
        attachments.keepUploadedFiles();
        return actions.submit();
      },
    },
  };
}
