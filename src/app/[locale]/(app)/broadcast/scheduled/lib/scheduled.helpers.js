// scheduled.helpers.js
import { dateLocale } from "@/i18n/dateLocale";

export const FIELD_MAP = {
  id: "id",
  organizationId: "organization_id",
  payload: "payload",
  channel: "channel",
  scheduledFor: "scheduled_for",
  timezone: "timezone",
  status: "status",
  createdAt: "created_at",
  updatedAt: "updated_at",
  createdById: "created_by_user_id",
  createdBy: "created_by_email",
  recipientCount: "recipient_count",
};

/*
 * «Ativas» (#340): o que ainda vai sair ou está a meio. Junta vários estados,
 * para as sequências a decorrer aparecerem logo ao abrir a página.
 */
export const ACTIVE_FILTER = "active";
const ACTIVE_STATUSES = ["scheduled", "sending", "running"];

export function matchesStatusFilter(status, filter) {
  if (filter === "all") return true;
  if (filter === ACTIVE_FILTER) return ACTIVE_STATUSES.includes(status);
  return status === filter;
}

/* Os estados em que uma sequência já acabou (#355). */
const CLOSED_CHAIN_STATUSES = ["completed", "failed", "stopped", "cancelled"];

/* O filtro mostra sequências que já acabaram? Só nesses é que se vão buscar. */
export function filterShowsClosedChains(filter) {
  return filter === "all" || CLOSED_CHAIN_STATUSES.includes(filter);
}

/* O que ainda vai sair lê-se do mais próximo para o mais distante. */
export function filterIsUpcoming(filter) {
  return filter === ACTIVE_FILTER || ACTIVE_STATUSES.includes(filter);
}

export const STATUS_OPTIONS = [
  ACTIVE_FILTER,
  "all",
  "scheduled",
  "sending",
  "running",
  "sent",
  "completed",
  "failed",
  "stopped",
  "cancelled",
];

export const CHANNEL_OPTIONS = ["all", "teams", "whatsapp"];

export function previewText(text = "", max = 110) {
  if (!text) return "-";
  return text.length > max ? `${text.slice(0, max).trim()}...` : text;
}

export function formatDateTime(value, timezone, locale) {
  if (!value) return "-";

  try {
    return new Intl.DateTimeFormat(dateLocale(locale), {
      dateStyle: "medium",
      timeStyle: "short",
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat(dateLocale(locale), {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  }
}

export function toDateInputValue(value) {
  if (!value) return "";
  const d = new Date(value);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toTimeParts(value) {
  if (!value) return { hour: "12", minute: "00" };
  const d = new Date(value);
  return {
    hour: String(d.getHours()).padStart(2, "0"),
    minute: String(d.getMinutes()).padStart(2, "0"),
  };
}

export function buildScheduledIso(date, hour, minute) {
  if (!date) return null;

  const safeHour = Math.max(0, Math.min(23, Number(hour || 0)));
  const safeMinute = Math.max(0, Math.min(59, Number(minute || 0)));

  const localDate = new Date(`${date}T00:00:00`);
  localDate.setHours(safeHour, safeMinute, 0, 0);

  return localDate.toISOString();
}

function normalizeStatus(status = "") {
  const value = String(status || "").toLowerCase();
  if (value === "queued") return "scheduled";
  if (value === "processing") return "sending";
  return value || "scheduled";
}

/* Quiz, sondagem e pergunta aberta (payload.question), ou null. */
export function getPayloadQuestion(payload) {
  const question = payload?.question;

  if (!question || typeof question !== "object") return null;
  if (!["quiz", "survey", "open"].includes(question.kind)) return null;

  return question;
}

function getPayloadMessage(payload) {
  if (!payload) return "";
  if (typeof payload === "string") return payload;

  /* Nas perguntas a mensagem fica vazia e o texto está em question.body. */
  const questionBody = getPayloadQuestion(payload)?.body;

  if (questionBody) return questionBody;

  return (
    payload.message ??
    payload.text ??
    payload.body ??
    payload.content ??
    payload.caption ??
    ""
  );
}

export function normalizeBroadcast(row) {
  const payload = row?.[FIELD_MAP.payload] ?? null;

  return {
    id: row?.[FIELD_MAP.id],
    message: getPayloadMessage(payload),
    questionKind: getPayloadQuestion(payload)?.kind ?? null,
    channel: String(row?.[FIELD_MAP.channel] ?? "teams").toLowerCase(),
    scheduledFor: row?.[FIELD_MAP.scheduledFor] ?? null,
    timezone: row?.[FIELD_MAP.timezone] ?? "Europe/Lisbon",
    status: normalizeStatus(row?.[FIELD_MAP.status]),
    createdAt: row?.[FIELD_MAP.createdAt] ?? null,
    updatedAt: row?.[FIELD_MAP.updatedAt] ?? null,
    createdById: row?.[FIELD_MAP.createdById] ?? null,
    createdBy: row?.[FIELD_MAP.createdBy] ?? null,
    recipientsCount: row?.[FIELD_MAP.recipientCount] ?? null,
    payload,
    raw: row,
  };
}

/*
 * Uma corrente (/api/message-chains) como linha da tabela. Nas que estão a
 * decorrer, a data é a do início.
 */
export function normalizeChain(chain) {
  return {
    id: chain.id,
    kind: "chain",
    message: chain.preview || "",
    questionKind: null,
    channel: String(chain.channel || "whatsapp").toLowerCase(),
    scheduledFor: chain.scheduledFor || chain.startedAt || chain.createdAt,
    timezone: chain.timezone || "Europe/Lisbon",
    status: chain.status,
    createdAt: chain.createdAt,
    createdById: chain.createdByUserId ?? null,
    createdBy: chain.createdByEmail ?? null,
    recipientsCount: chain.recipientCount,
    chain,
  };
}

/* Quem criou: o email, ou o aviso de que a conta já não se encontra. */
export function creatorLabel(item, translation) {
  if (item?.createdBy) return item.createdBy;
  return item?.createdById ? translation("Table.unknownCreator") : "-";
}

export function isChain(item) {
  return item?.kind === "chain";
}

/* O servidor só deixa alterar mensagens que ainda estão na fila. */
export function canEditItem(item) {
  return !isChain(item) && item.status === "scheduled";
}

export function canDeleteItem(item) {
  return !isChain(item) && !["sending", "sent"].includes(item.status);
}

/* Uma sequência que já acabou só se consulta. */
export function isClosedChain(item) {
  return isChain(item) && CLOSED_CHAIN_STATUSES.includes(item.status);
}

/* Uma corrente cancela-se antes de começar e para-se a decorrer. */
export function canCloseChain(item) {
  return isChain(item) && ["scheduled", "running"].includes(item.status);
}

/* Grupos do Teams de uma mensagem agendada para grupos (#166), ou null. */
export function getScheduledGroups(item) {
  const payload = item?.payload || {};
  const ids = Array.isArray(payload.groupIds) ? payload.groupIds : [];

  if (!ids.length) return null;

  const names = new Map(
    (Array.isArray(payload.groups) ? payload.groups : []).map((group) => [
      group.id,
      group.name,
    ]),
  );

  return ids.map((id) => ({ id, name: names.get(id) || null }));
}
