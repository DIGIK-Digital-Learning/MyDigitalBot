"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { hasReplyButtons } from "@/lib/whatsapp/question";
import { convertLinksForButton } from "@/lib/whatsapp/linkButton";

const EMPTY_ARRAY = [];

/*
 * O que está no telemóvel: o texto, os ficheiros e os links da mensagem.
 * Numa sequência, são os do passo aberto; fora dela, os da mensagem.
 */
export default function useComposerContent({ channel, messageType, chain }) {
  const { isQuizMode, isSurveyMode, isOpenQuestionMode, quiz, survey } =
    messageType;
  const { setQuiz, setSurvey, openQuestion, setOpenQuestion } = messageType;
  const { chainMode, activeChainStep, updateActiveChainStep } = chain;

  const [message, setMessage] = useState("");
  const [files, setFiles] = useState([]);
  const [trackedLinks, setTrackedLinks] = useState([]);

  const isWhatsapp = channel === "whatsapp";

  const activeChainStepFiles = activeChainStep?.files || EMPTY_ARRAY;
  const activeChainStepTrackedLinks =
    activeChainStep?.trackedLinks || EMPTY_ARRAY;

  /* Todos os ficheiros por enviar, também os dos passos fechados. */
  const allFiles = [
    ...files,
    ...chain.chainSteps.flatMap((step) => step.files || EMPTY_ARRAY),
  ];

  /* Numa cadeia, o passo ativo pode ser um quiz ou uma pergunta aberta. */
  const chainQuestionKind =
    chainMode && ["quiz", "survey", "open"].includes(activeChainStep?.kind)
      ? activeChainStep.kind
      : null;

  const composerMessage = chainMode ? activeChainStep?.message || "" : message;
  const composerFiles = chainMode ? activeChainStepFiles : files;
  const composerTrackedLinks = chainMode
    ? activeChainStepTrackedLinks
    : trackedLinks;

  /* Os caracteres só contam na mensagem normal e nos passos da corrente. */
  const countsMessageChars =
    chainMode || (!isQuizMode && !isSurveyMode && !isOpenQuestionMode);

  const activeQuestionKind = isQuizMode
    ? "quiz"
    : isSurveyMode
      ? "survey"
      : isOpenQuestionMode
        ? "open"
        : chainQuestionKind;

  /*
   * No WhatsApp, o link vai num botão e não entra no texto. Quiz e
   * sondagem já têm botões de resposta, e o Teams não tem este botão: aí o
   * link entra no texto, como pastilha.
   */
  const linkButtonAllowed = isWhatsapp && !hasReplyButtons(activeQuestionKind);

  const setComposerMessage = useCallback(
    (nextValue) => {
      if (!chainMode) {
        setMessage(nextValue);
        return;
      }

      updateActiveChainStep((step) => ({
        message:
          typeof nextValue === "function"
            ? nextValue(step.message || "")
            : nextValue,
      }));
    },
    [chainMode, updateActiveChainStep],
  );

  const setComposerFiles = useCallback(
    (nextValue) => {
      if (!chainMode) {
        setFiles(nextValue);
        return;
      }

      updateActiveChainStep((step) => ({
        files:
          typeof nextValue === "function"
            ? nextValue(step.files || [])
            : nextValue,
      }));
    },
    [chainMode, updateActiveChainStep],
  );

  const setComposerTrackedLinks = useCallback(
    (nextValue) => {
      if (!chainMode) {
        setTrackedLinks(nextValue);
        return;
      }

      updateActiveChainStep((step) => ({
        trackedLinks:
          typeof nextValue === "function"
            ? nextValue(step.trackedLinks || [])
            : nextValue,
      }));
    },
    [chainMode, updateActiveChainStep],
  );

  /* Texto do tipo de mensagem aberto: mensagem livre ou enunciado. */
  const activeBodyText = isQuizMode
    ? quiz.body
    : isSurveyMode
      ? survey.body
      : isOpenQuestionMode
        ? openQuestion.body
        : chainQuestionKind === "open"
          ? activeChainStep.openQuestion?.body
          : chainQuestionKind
            ? activeChainStep[chainQuestionKind]?.body
            : composerMessage;

  function setActiveBodyText(text) {
    if (isQuizMode) return setQuiz((q) => ({ ...q, body: text }));
    if (isSurveyMode) return setSurvey((s) => ({ ...s, body: text }));
    if (isOpenQuestionMode) {
      return setOpenQuestion((q) => ({ ...q, body: text }));
    }

    if (chainQuestionKind) {
      const field =
        chainQuestionKind === "open" ? "openQuestion" : chainQuestionKind;

      return updateActiveChainStep((step) => ({
        [field]: { ...step[field], body: text },
      }));
    }

    return setComposerMessage(text);
  }

  /*
   * Ao trocar de canal ou de tipo de mensagem, o link muda de forma: na
   * mensagem de WhatsApp vai no botão; no Teams, no quiz e na sondagem
   * volta ao texto, como pastilha. Só converte quando se muda de um lado
   * para o outro, nunca a meio da escrita.
   */
  const lastLinkButtonAllowed = useRef(linkButtonAllowed);

  useEffect(() => {
    if (lastLinkButtonAllowed.current === linkButtonAllowed) return;
    lastLinkButtonAllowed.current = linkButtonAllowed;

    const result = convertLinksForButton({
      text: activeBodyText,
      links: composerTrackedLinks,
      buttonAllowed: linkButtonAllowed,
    });

    if (!result.changed) return;

    setComposerTrackedLinks(result.links);
    setActiveBodyText(result.text);
  });

  /* Corpo que leva o botão do link na pré-visualização. */
  const activeBody = isOpenQuestionMode
    ? openQuestion.body
    : chainQuestionKind === "open"
      ? activeChainStep.openQuestion?.body
      : composerMessage;

  return {
    isWhatsapp,
    chainQuestionKind,
    composerMessage,
    composerFiles,
    allFiles,
    composerTrackedLinks,
    setComposerMessage,
    setComposerFiles,
    setComposerTrackedLinks,
    countsMessageChars,
    linkButtonAllowed,
    activeBody,
  };
}
