/*
 * Regras puras dos limites do plano na página de envio: conteúdo da
 * mensagem (#187), envios de hoje (#188) e agendadas (#186).
 */

import { effectiveFileSizeMb } from "@/lib/plans/messageLimits";

import {
  formatDailyResetTime,
  getChannelLabel,
} from "./broadcastResults.helpers";

/*
 * Limites do conteúdo da mensagem (#187): caracteres (como a pessoa os vê),
 * ficheiros por mensagem, MB por ficheiro e passos da corrente. Enquanto os
 * limites não chegam, nada é bloqueado (a corrente fica nos 10 de antes); o
 * servidor decide na mesma.
 */
export function planMessageLimits(planLimits) {
  const fileSizeLimitMb = effectiveFileSizeMb(planLimits?.fileSizeMb);

  return {
    messageCharLimit: planLimits?.messageChars ?? null,
    filesPerMessageLimit: planLimits?.filesPerMessage ?? null,
    fileSizeLimitMb,
    fileSizeLimitBytes: fileSizeLimitMb * 1024 * 1024,
    chainStepsLimit: planLimits ? (planLimits.chainMessages ?? Infinity) : 10,
  };
}

/*
 * Envios de hoje no canal (#188): 10 por dia em cada canal, para a conta
 * toda. Um envio gasta 1, seja para quantos colaboradores for; uma corrente
 * gasta 1 por mensagem. Sem os números (ainda a carregar ou sem limite no
 * plano) nada é bloqueado: o servidor decide na mesma.
 */
export function dailySendsStatus({
  planLimits,
  planUsage,
  dailySendsResetAt,
  channel,
  chainMode,
  chainStepsCount,
  locale,
  translation,
}) {
  const limit = planLimits?.dailyMessagesPerChannel ?? null;
  const used = planUsage?.dailySends?.[channel] ?? null;
  const needed = chainMode ? chainStepsCount : 1;
  const remaining =
    limit === null || used === null ? null : Math.max(limit - used, 0);
  const full = remaining !== null && needed > remaining;
  const resetTime = formatDailyResetTime(dailySendsResetAt, locale);

  const warning = !full
    ? null
    : chainMode && remaining > 0
      ? translation("Plans.limits.dailyChain", {
          steps: needed,
          remaining,
          channel: getChannelLabel(channel),
          time: resetTime,
        })
      : translation("Plans.limits.daily", {
          limit,
          channel: getChannelLabel(channel),
          time: resetTime,
        });

  return { limit, used, needed, remaining, full, resetTime, warning };
}

/*
 * Limite de agendadas do plano (#186): com a conta cheia, Agendar fica
 * desativado (enviar já continua possível). As correntes não contam.
 */
export function isScheduledFull({
  deliveryMode,
  chainMode,
  planLimits,
  planUsage,
}) {
  return (
    deliveryMode === "schedule" &&
    !chainMode &&
    planLimits?.scheduledMessages != null &&
    planUsage?.scheduledMessages != null &&
    planUsage.scheduledMessages >= planLimits.scheduledMessages
  );
}
