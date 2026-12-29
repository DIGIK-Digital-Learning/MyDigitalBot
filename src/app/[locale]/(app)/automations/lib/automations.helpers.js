import { dateLocale } from "@/i18n/dateLocale";
import { IN_FLIGHT_QUEUE_STATUSES } from "./automations.constants";

export function formatDateTime(value, locale) {
  if (!value) return "-";

  try {
    return new Date(value).toLocaleString(dateLocale(locale));
  } catch {
    return value;
  }
}

export function safeJsonParse(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === "object") return value;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function summarizeMessage(payload) {
  const p = safeJsonParse(payload, {});
  return p.messageResolved || p.message || "-";
}

export function summarizeMaterializedMessage(item) {
  const scheduledPayload = safeJsonParse(
    item?.scheduled_broadcast?.payload,
    {},
  );

  return (
    scheduledPayload.messageResolved ||
    scheduledPayload.message ||
    summarizeMessage(item?.payload)
  );
}

export function summarizeError(value) {
  if (!value) return "-";

  if (typeof value !== "string") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  return value;
}

export function summarizeQueueDetails(run) {
  if (run?.last_error) return summarizeError(run.last_error);
  return summarizeMessage(run?.payload);
}

/* A fila mostra o que ainda não passou a envio agendado concluído. */
export function selectQueueRuns(runs) {
  return runs.filter(
    (run) =>
      !run.scheduled_broadcast_id || IN_FLIGHT_QUEUE_STATUSES.has(run.status),
  );
}

function matches(parts, term) {
  return parts.join(" ").toLowerCase().includes(term);
}

export function filterRules(rules, q) {
  const term = q.trim().toLowerCase();
  if (!term) return rules;

  return rules.filter((rule) => {
    const payload = safeJsonParse(rule.payload, {});
    return matches(
      [rule.name, rule.channel, rule.trigger_type, payload.message || ""],
      term,
    );
  });
}

export function filterQueueRuns(queueRuns, q, ruleMap) {
  const term = q.trim().toLowerCase();
  if (!term) return queueRuns;

  return queueRuns.filter((run) =>
    matches(
      [
        ruleMap.get(run.rule_id)?.name || "",
        run.user_row?.name || "",
        run.channel,
        run.trigger_type,
        run.status,
        summarizeQueueDetails(run),
      ],
      term,
    ),
  );
}

export function filterDeliveries(materialized, q, ruleMap) {
  const term = q.trim().toLowerCase();
  if (!term) return materialized;

  return materialized.filter((item) =>
    matches(
      [
        ruleMap.get(item.rule_id)?.name || "",
        item.channel,
        item.trigger_type,
        item.status,
        item.user_row?.name || "",
        item.scheduled_broadcast?.status || "",
        summarizeMaterializedMessage(item),
      ],
      term,
    ),
  );
}

/*
 * O atraso pede-se em dias porque os envios só correm uma vez por dia (#346).
 * A base continua a guardar minutos, por isso as regras antigas podem ter
 * atrasos que não são dias certos.
 */
const MINUTES_PER_DAY = 24 * 60;

export function daysToDelayMinutes(days) {
  return days * MINUTES_PER_DAY;
}

/* Dias a pôr no formulário; null quando o atraso não é de dias certos. */
export function delayMinutesToDays(minutes) {
  const days = Number(minutes || 0) / MINUTES_PER_DAY;
  return Number.isInteger(days) ? days : null;
}

/* Chave e valores do texto do atraso na lista de regras. */
export function delayLabel(minutes) {
  const total = Number(minutes || 0);
  const days = Math.floor(total / MINUTES_PER_DAY);

  if (total <= 0) return { key: "nextSend", values: {} };
  if (days === 0) return { key: "lessThanDay", values: {} };

  return {
    key: total % MINUTES_PER_DAY === 0 ? "days" : "moreThanDays",
    values: { days },
  };
}

/* Chave de tradução do nome de um gatilho. */
export function triggerLabelKey(value) {
  switch (value) {
    case "user.created":
      return "userCreated";
    case "user.inactive":
      return "userInactive";
    case "message.read":
      return "messageRead";
    case "message.unread":
      return "messageUnread";
    default:
      return "unknown";
  }
}
