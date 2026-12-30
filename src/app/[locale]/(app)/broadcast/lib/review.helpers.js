import { buttonLinkBubbles, chooseButtonLink } from "@/lib/whatsapp/linkButton";

import { NAME_KEYS, COMPANY_KEYS } from "./constants";
import { normalizeTrackedLinks } from "./composer.helpers";
import { isImageContentType, isVideoContentType } from "./helpers";

const TOKEN_PATTERN = /\{\{\s*([\w.-]+)\s*\}\}/;

/* O que a pergunta tem além do texto: as opções e a resposta esperada. */
function questionParts(kind, question) {
  if (kind === "open") {
    return { options: [], expectedAnswer: question.expectedAnswer };
  }

  return {
    options: (question?.options || [])
      .filter((option) => option.label?.trim())
      .map((option) => ({
        label: option.label,
        correct: kind === "quiz" && Boolean(option.correct),
      })),
    expectedAnswer: null,
  };
}

/*
 * Como saem os links, com as regras do envio (planLinkMessages): no WhatsApp,
 * um botão por baixo da mensagem e os outros em balões à parte; no Teams, no
 * fim do texto.
 */
function linkPlan({ isWhatsapp, kind, text, hasImages, trackedLinks }) {
  const bubbles = buttonLinkBubbles(trackedLinks);

  if (!isWhatsapp) {
    return {
      button: null,
      bubbles: [],
      inTextLabels: bubbles.map((bubble) => bubble.link.label),
    };
  }

  const buttonCanGo = !hasImages && (kind === "message" || kind === "open");
  const button = buttonCanGo ? chooseButtonLink(text, trackedLinks) : null;

  return {
    button: button ? { buttonText: button.buttonText } : null,
    bubbles: bubbles
      .filter((bubble) => bubble.link !== button?.link)
      .map(({ link, buttonText, text: bubbleText }) => ({
        key: link.key,
        buttonText,
        text: bubbleText,
      })),
    inTextLabels: [],
  };
}

function reviewItem({
  isWhatsapp,
  kind,
  question,
  message,
  files,
  trackedLinks,
  delay,
}) {
  const text = kind === "message" ? message : question.body;
  const allFiles = files || [];
  const images = allFiles.filter((f) => isImageContentType(f.contentType));
  const videos = allFiles.filter((f) => isVideoContentType(f.contentType));

  return {
    kind,
    text,
    ...questionParts(kind, question),
    images,
    videos,
    documents: allFiles.filter((f) => !images.includes(f) && !videos.includes(f)),
    linkPlan: linkPlan({
      isWhatsapp,
      kind,
      text,
      hasImages: images.length > 0,
      trackedLinks: trackedLinks || [],
    }),
    links: normalizeTrackedLinks(trackedLinks),
    delayMinutes: delay,
  };
}

/*
 * O que vai sair, para o passo «Rever» (#353): uma mensagem ou, numa
 * sequência, uma por passo. `delayMinutes` é null fora das sequências e na
 * primeira mensagem.
 */
export function reviewMessages({ messageType, chain, content }) {
  const { isWhatsapp } = content;

  if (chain.chainMode) {
    return chain.chainSteps.map((step, index) =>
      reviewItem({
        isWhatsapp,
        kind: step.kind,
        question: { quiz: step.quiz, survey: step.survey, open: step.openQuestion }[
          step.kind
        ],
        message: step.message,
        files: step.files,
        trackedLinks: step.trackedLinks,
        delay: index === 0 ? null : step.delayAfterPreviousReadMinutes,
      }),
    );
  }

  const kind = messageType.isQuizMode
    ? "quiz"
    : messageType.isSurveyMode
      ? "survey"
      : messageType.isOpenQuestionMode
        ? "open"
        : "message";

  return [
    reviewItem({
      isWhatsapp,
      kind,
      question: {
        quiz: messageType.quiz,
        survey: messageType.survey,
        open: messageType.openQuestion,
      }[kind],
      message: content.composerMessage,
      files: content.composerFiles,
      trackedLinks: content.composerTrackedLinks,
      delay: null,
    }),
  ];
}

/* Parte o texto nas tags: { text } ou { token }. */
export function splitTokens(text = "") {
  return String(text)
    .split(/(\{\{\s*[\w.-]+\s*\}\})/)
    .filter(Boolean)
    .map((part) => {
      const token = part.match(TOKEN_PATTERN)?.[1];
      return token ? { token: token.toLowerCase() } : { text: part };
    });
}

/* O nome de uma tag, como aparece no editor. */
export function tokenName(token, links, translation) {
  if (NAME_KEYS.includes(token)) {
    return translation("Broadcast.composer.variableName");
  }
  if (COMPANY_KEYS.includes(token)) {
    return translation("Broadcast.composer.variableCompany");
  }

  const link = links.find((item) => `link.${item.key}` === token);
  return link ? `Link: ${link.label}` : token;
}
