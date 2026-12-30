/*
 * Regras puras do conteúdo da mensagem: links rastreados, mensagens que só
 * têm links, passos da sequência completos e limites do plano (#187).
 */

import {
  isQuizValid,
  isSurveyValid,
  normalizeOpenQuestion,
} from "@/lib/whatsapp/question";
import { isOnlyTrackedLinks } from "@/lib/whatsapp/linkButton";
import { visibleMessageLength } from "@/lib/plans/messageLimits";

import { NAME_KEYS } from "./constants";
import { buttonFieldsOf, sanitizeTrackedKey } from "./helpers";

const NAME_TOKEN_PATTERN = new RegExp(
  `\\{\\{\\s*(${NAME_KEYS.join("|")})\\s*\\}\\}`,
  "i",
);

/* Links com nome curto, texto e destino; os incompletos ficam de fora. */
export function normalizeTrackedLinks(links = []) {
  return (links || [])
    .map((link) => ({
      key: sanitizeTrackedKey(link.key),
      label: String(link.label || "").trim(),
      destinationUrl: String(link.destinationUrl || "").trim(),
      ...buttonFieldsOf(link),
    }))
    .filter((link) => link.key && link.label && link.destinationUrl);
}

/* Todos os links completos e sem nomes curtos repetidos. */
export function trackedLinksAreValid(links = []) {
  const normalized = normalizeTrackedLinks(links);

  return (
    normalized.length === (links || []).length &&
    new Set(normalized.map((link) => link.key)).size === normalized.length
  );
}

export function hasInvalidDestination(normalizedLinks = []) {
  return normalizedLinks.some(
    (link) => !/^https?:\/\//i.test(link.destinationUrl),
  );
}

/*
 * No WhatsApp o link vai num botão, e uma mensagem com botão precisa de
 * texto: só links (no texto ou no botão), sem anexos, não se envia. No
 * Teams o link aparece com o nome e fica bem sozinho; com um anexo, o
 * link segue no texto.
 */
export function needsTextBesideLinks({
  isWhatsapp,
  message,
  files = [],
  links = [],
}) {
  if (!isWhatsapp || files.length > 0) return false;

  const text = String(message || "");

  return (
    isOnlyTrackedLinks(text) ||
    (!text.trim() && (links || []).some((link) => link.button))
  );
}

/*
 * Porque é que a mensagem não pode ir para um grupo do Teams (#166): num grupo
 * não há um destinatário único. Devolve a chave do texto em Broadcast.groups,
 * ou null se pode.
 */
export function groupMessageIssue({ message, trackedLinks }) {
  if ((trackedLinks || []).length) return "noTrackedLinks";
  if (NAME_TOKEN_PATTERN.test(message || "")) return "noNameVariable";
  return null;
}

export function chainStepHasContent(step, isWhatsapp) {
  if (step.kind === "quiz") return isQuizValid(step.quiz);
  if (step.kind === "survey") return isSurveyValid(step.survey);
  if (step.kind === "open")
    return !normalizeOpenQuestion(step.openQuestion).error;

  const message = String(step.message || "");
  const files = Array.isArray(step.files) ? step.files : [];

  return (
    (message.trim().length > 0 || files.length > 0) &&
    !needsTextBesideLinks({
      isWhatsapp,
      message,
      files,
      links: step.trackedLinks,
    })
  );
}

/* Mensagem acima dos caracteres ou dos ficheiros do plano (#187). */
export function messageOverLimit(
  text,
  fileList,
  { messageCharLimit, filesPerMessageLimit },
) {
  const tooLong =
    messageCharLimit !== null &&
    visibleMessageLength(text || "") > messageCharLimit;
  const tooManyFiles =
    filesPerMessageLimit !== null &&
    (fileList || []).length > filesPerMessageLimit;
  return tooLong || tooManyFiles;
}
