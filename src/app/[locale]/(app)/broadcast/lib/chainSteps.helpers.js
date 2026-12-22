/*
 * Regras puras da sequência (corrente de leitura): tempos de espera entre
 * passos, cópia de um passo e a pergunta que cada passo leva.
 */

import { makeChainStep, makeTrackedLinkDraft } from "./helpers";

export const MAX_CHAIN_DELAY_MINUTES = 10080; // 7 days
export const MAX_CHAIN_DELAY_HOURS = 168;

export function splitDelayMinutes(totalMinutes) {
  const total = Number(totalMinutes || 0);

  if (!Number.isFinite(total) || total <= 0) {
    return {
      hours: 0,
      minutes: 0,
    };
  }

  return {
    hours: Math.floor(total / 60),
    minutes: total % 60,
  };
}

export function clampNumber(value, min, max) {
  const number = Number(value);

  if (!Number.isFinite(number)) return min;

  return Math.min(Math.max(Math.floor(number), min), max);
}

/* Tempo de espera escrito à mão: inteiro entre 0 e 7 dias. */
export function clampChainDelay(value) {
  const raw = Number(value);

  return Number.isFinite(raw)
    ? Math.min(Math.max(Math.floor(raw), 0), MAX_CHAIN_DELAY_MINUTES)
    : 0;
}

/* Novo total de minutos depois de mudar só as horas ou só os minutos. */
export function mergeDelayPart(currentDelay, part, value) {
  const current = splitDelayMinutes(currentDelay);

  const nextHours =
    part === "hours"
      ? clampNumber(value, 0, MAX_CHAIN_DELAY_HOURS)
      : current.hours;

  const nextMinutes =
    part === "minutes" ? clampNumber(value, 0, 59) : current.minutes;

  return nextHours * 60 + nextMinutes;
}

export function normalizeDelayMinutes(value) {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    return 0;
  }

  return Math.min(Math.floor(number), MAX_CHAIN_DELAY_MINUTES);
}

export function chainStepDelayValid(step, index) {
  if (index === 0) return true;

  const value = Number(step.delayAfterPreviousReadMinutes || 0);

  return (
    Number.isFinite(value) && value >= 0 && value <= MAX_CHAIN_DELAY_MINUTES
  );
}

/* Cópia de um passo, com links novos (ids próprios) e as opções copiadas. */
export function copyChainStep(current = makeChainStep()) {
  return makeChainStep({
    kind: current.kind || "message",
    quiz: current.quiz
      ? {
          ...current.quiz,
          options: (current.quiz.options || []).map((option) => ({
            ...option,
          })),
        }
      : undefined,
    survey: current.survey
      ? {
          ...current.survey,
          options: (current.survey.options || []).map((option) => ({
            ...option,
          })),
        }
      : undefined,
    openQuestion: current.openQuestion
      ? { ...current.openQuestion }
      : undefined,
    message: current.message || "",
    files: Array.isArray(current.files) ? [...current.files] : [],
    trackedLinks: Array.isArray(current.trackedLinks)
      ? current.trackedLinks.map((link) => ({
          ...link,
          id: makeTrackedLinkDraft().id,
        }))
      : [],
    delayAfterPreviousReadMinutes: Number(
      current.delayAfterPreviousReadMinutes || 0,
    ),
  });
}

/*
 * Payload de um passo com pergunta: a pergunta é a própria mensagem; os
 * anexos e os links do passo seguem com ela.
 */
export function chainStepQuestionPayload(step) {
  if (step.kind === "quiz") return { kind: "quiz", ...step.quiz };
  if (step.kind === "survey") return { kind: "survey", ...step.survey };
  if (step.kind === "open") return { kind: "open", ...step.openQuestion };
  return null;
}
