import { NICE_STEPS, PERIOD_OPTIONS } from "./analytics.constants";

/* Contas das métricas: sem React nem CSS, para se poderem testar sozinhas. */

/**
 * Converte um valor para número de forma segura.
 */
export function safeNumber(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

/**
 * Calcula uma percentagem de forma segura, limitada a 100.
 */
export function safePercent(part, total) {
  const totalNumber = safeNumber(total);
  if (totalNumber <= 0) return 0;
  return Math.min(100, Math.round((safeNumber(part) / totalNumber) * 100));
}

export const toDate = (value) => new Date(`${value}T00:00:00Z`);

/**
 * "10 jun" / "Jun 10": dia e mês curtos, sem preposições nem ponto final.
 */
export function shortDay(date, locale) {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" })
    .formatToParts(date)
    .filter((part) => part.type === "day" || part.type === "month")
    .map((part) => part.value.replace(/\.$/, ""))
    .join(" ");
}

export function fullDay(date, locale) {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Arredonda o máximo do eixo para um valor "limpo" logo acima do valor real,
 * para a linha aproveitar a altura do gráfico.
 */
export function niceCeil(value) {
  if (value <= 0) return 1;
  if (value <= 5) return Math.ceil(value);
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const ratio = value / base;
  const step = NICE_STEPS.find((candidate) => ratio <= candidate) || 10;
  return Math.round(step * base);
}

/**
 * Converte uma série diária da API em pontos {date, value}.
 */
export function toPoints(series, key) {
  return (Array.isArray(series) ? series : []).map((item) => ({
    date: item.date,
    value: safeNumber(item[key]),
  }));
}

/**
 * Resumo numérico de uma série: total, pico, média e últimos 7 dias.
 */
export function summarize(points) {
  const values = points.map((point) => point.value);
  const total = values.reduce((sum, value) => sum + value, 0);
  const activeDays = values.filter((value) => value > 0).length;
  const peakIndex = values.length ? values.indexOf(Math.max(...values)) : -1;
  const lastWeek = values.slice(-7).reduce((sum, value) => sum + value, 0);
  const previousWeek = values.slice(-14, -7).reduce((sum, value) => sum + value, 0);

  return {
    total,
    days: values.length,
    activeDays,
    average: values.length ? total / values.length : 0,
    activeAverage: activeDays ? total / activeDays : 0,
    peakIndex,
    peakValue: peakIndex >= 0 ? values[peakIndex] : 0,
    lastWeek,
    previousWeek,
  };
}

/**
 * Os 10 dias com mais atividade, do maior para o menor.
 */
export function topDays(points) {
  return [...points]
    .filter((point) => point.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
}

/**
 * Variação da última semana face à anterior, em %; `null` sem base.
 */
export function weekDeltaPercent(summary) {
  if (summary.previousWeek <= 0) return null;
  return Math.round(((summary.lastWeek - summary.previousWeek) / summary.previousWeek) * 100);
}

/**
 * Dados recebidos da API, separados por grupo.
 */
export function metricGroups(metrics) {
  return {
    users: metrics?.users ?? {},
    assistants: metrics?.assistants ?? {},
    messages: metrics?.messages ?? {},
    automations: metrics?.automations ?? {},
    scheduledBroadcasts: metrics?.scheduledBroadcasts ?? {},
    trackedLinks: metrics?.trackedLinks ?? {},
    pendingOutreach: metrics?.pendingOutreach ?? {},
    daily: metrics?.daily ?? {},
    rankings: metrics?.rankings ?? {},
  };
}

/**
 * Tentativas de envio: as mensagens que saíram mais as que falharam.
 */
export function sendAttempts(messages) {
  return safeNumber(messages?.sent) + safeNumber(messages?.failed);
}

/**
 * Percentagens e contas calculadas para as células.
 *
 * Taxa de leitura = lidas ÷ enviadas; taxa de falha = falhadas ÷ tentativas
 * (#339). O Excel usa as mesmas contas, em fórmula.
 */
export function metricRates({ users, messages, trackedLinks, automations, scheduledBroadcasts }) {
  return {
    assistantCoverageRate: safePercent(users.withAssistant, users.total),
    readRate: safePercent(messages.read, messages.sent),
    failedMessageRate: safePercent(messages.failed, sendAttempts(messages)),
    clicksPerLink:
      safeNumber(trackedLinks.totalLinks) > 0
        ? safeNumber(trackedLinks.totalClicks) / safeNumber(trackedLinks.totalLinks)
        : 0,
    activeIssues:
      safeNumber(automations.runsFailed) +
      safeNumber(scheduledBroadcasts.failed),
  };
}

/**
 * Séries diárias prontas para os gráficos e para o modal de detalhe.
 * `t` traduz os títulos.
 */
export function buildTrends(daily, t) {
  return [
    {
      key: "messages",
      title: t("trends.messagesTitle"),
      description: t("trends.messagesDescription"),
      points: toPoints(daily.messages ?? [], "messages"),
      tone: "brand",
    },
    {
      key: "clicks",
      title: t("trends.clicksTitle"),
      description: t("trends.clicksDescription"),
      points: toPoints(daily.clicks ?? [], "clicks"),
      tone: "brand",
    },
    {
      key: "automations",
      title: t("trends.automationsTitle"),
      description: t("trends.automationsDescription"),
      points: toPoints(daily.automationRuns ?? [], "processed"),
      tone: "brand",
    },
    {
      key: "failures",
      title: t("trends.failuresTitle"),
      description: t("trends.failuresDescription"),
      points: toPoints(daily.failedMessages ?? [], "failures"),
      tone: "danger",
    },
  ];
}

export function periodLabelKey(period) {
  return PERIOD_OPTIONS.find((option) => option.value === period)?.labelKey || "periods.all";
}
