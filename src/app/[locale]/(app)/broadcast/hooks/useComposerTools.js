"use client";

import { useCallback, useMemo } from "react";

import { COMPANY_KEYS, NAME_KEYS } from "../lib/constants";
import useTextSuggestion from "./useTextSuggestion";
import useImageSuggestion from "./useImageSuggestion";

/*
 * O que o telemóvel recebe para escrever a mensagem: as pastilhas
 * (variáveis e links), o "+" com os anexos, as sugestões da IA e os limites
 * do plano. É o mesmo em todos os tipos de mensagem: os ficheiros e os links
 * pertencem ao composer (ou ao passo ativo da corrente), não ao tipo.
 */
export default function useComposerTools({
  orgId,
  translation,
  editorRef,
  channel,
  messageType,
  chain,
  chainQuestionKind,
  isGroupAudience,
  linkButtonAllowed,
  attachments,
  links,
  linksPanel,
  messageLimits,
}) {
  const { composeMode, isQuizMode, isSurveyMode, isOpenQuestionMode } =
    messageType;
  const { chainMode, activeChainStepIndex } = chain;
  const { normalizedTrackedLinks } = links;

  /*
   * Rótulos das pastilhas no balão. Nome e empresa são preenchidos no envio;
   * os links rastreados vêm da lista de links desta mensagem.
   */
  const tokenLabel = useCallback(
    (key) => {
      const k = String(key || "").toLowerCase();

      if (NAME_KEYS.includes(k)) {
        return translation("Broadcast.composer.variableName");
      }

      if (COMPANY_KEYS.includes(k)) {
        return translation("Broadcast.composer.variableCompany");
      }

      if (k.startsWith("link.")) {
        const linkKey = k.slice("link.".length);
        const link = normalizedTrackedLinks.find((l) => l.key === linkKey);
        return `Link: ${link?.label || linkKey}`;
      }

      return null;
    },
    [normalizedTrackedLinks, translation],
  );

  /* Num grupo não há nome do destinatário nem links rastreados (#166). */
  const composerVariables = useMemo(
    () =>
      isGroupAudience
        ? [
            {
              key: "empresa",
              kind: "company",
              label: translation("Broadcast.composer.variableCompany"),
            },
          ]
        : [
            {
              key: "nome",
              kind: "name",
              label: translation("Broadcast.composer.variableName"),
            },
            {
              key: "empresa",
              kind: "company",
              label: translation("Broadcast.composer.variableCompany"),
            },
            ...normalizedTrackedLinks
              .filter((l) => !(linkButtonAllowed && l.button))
              .map((l) => ({
                key: `link.${l.key}`,
                kind: "link",
                label: `Link: ${l.label}`,
              })),
          ],
    [isGroupAudience, linkButtonAllowed, normalizedTrackedLinks, translation],
  );

  function insertToken(key) {
    editorRef.current?.insertToken?.(key);
  }

  /* Tipo de texto que a IA vai propor: mensagem ou enunciado de pergunta. */
  const suggestKind =
    chainQuestionKind ||
    (isQuizMode
      ? "quiz"
      : isSurveyMode
        ? "survey"
        : isOpenQuestionMode
          ? "open"
          : "message");

  const resetKey = `${channel}:${composeMode}:${chainMode}:${activeChainStepIndex}`;

  /* A sugestão vive dentro do telemóvel: pedido na barra, proposta no balão. */
  const textSuggestion = useTextSuggestion({
    orgId,
    kind: suggestKind,
    editorRef,
    resetKey,
  });

  /*
   * A imagem com IA também vive no telemóvel. Ao usá-la, segue pelo mesmo
   * upload das imagens escolhidas no computador.
   */
  const imageSuggestion = useImageSuggestion({
    orgId,
    resetKey,
    onUse: attachments.attachSuggestedImage,
  });

  const composerTools = {
    editorRef,
    tokenLabel,
    variables: composerVariables,
    onInsertToken: insertToken,
    imageFiles: attachments.imageFiles,
    videoFiles: attachments.videoFiles,
    otherFiles: attachments.otherFiles,
    onRemoveFile: attachments.removeFile,
    onPickThumbnail: attachments.openThumbnailPicker,
    onRemoveThumbnail: attachments.removeThumbnail,
    onAddFile: attachments.openFilePicker,
    onPickFromMedia: attachments.setMediaPickerKind,
    onAddLink: linksPanel.open,
    /* #235: o 🔗 na barra da mensagem abre e fecha o painel dos links. */
    linksToggle: {
      active: linksPanel.isOpen,
      count: links.trackedLinksCount,
      onToggle: linksPanel.toggle,
    },
    suggest: textSuggestion,
    imageSuggest: imageSuggestion,
    linkPreview: links.linkPreview,
    onRemoveLink: links.removeTrackedLink,
    /*
     * Limites da mensagem (#187), para o balão (contadores) e o "+"
     * (tipos de ficheiro desativados no limite).
     */
    messageLimits,
    /* No WhatsApp só seguem imagens (#338). */
    unsupportedFiles:
      channel === "whatsapp"
        ? {
            kinds: ["video", "document"],
            hint: translation("Broadcast.composer.whatsappImagesOnly"),
          }
        : null,
  };

  /* Num grupo não há links rastreados (#166): o "+" deixa de os oferecer. */
  if (isGroupAudience) {
    composerTools.onAddLink = null;
    composerTools.linksToggle = null;
  }

  return composerTools;
}
