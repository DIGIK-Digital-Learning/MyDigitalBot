/*
 * Regras puras da resposta de um envio: quantos chegaram, a quem não chegou
 * e porquê, e o texto do aviso final.
 */

import { translateServerMessage } from "@/lib/i18n/translateServerMessage";
import { DAILY_SENDS_TIME_ZONE } from "@/lib/plans/dailySends";

export function getRecipientLabel(count, translation) {
  return count === 1
    ? `1 ${translation("Broadcast.recipient")}`
    : `${count} ${translation("Broadcast.smallRecipients")}`;
}

export function getChannelLabel(channel) {
  return channel === "whatsapp" ? "WhatsApp" : "Teams";
}

/*
 * Hora a que os envios de hoje voltam a 0 (#188), sempre na hora de Lisboa
 * ("00:01"). Sem a hora do servidor, mostra a regra.
 */
export function formatDailyResetTime(resetsAt, locale) {
  const date = resetsAt ? new Date(resetsAt) : null;
  if (!date || Number.isNaN(date.getTime())) return "00:01";

  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: DAILY_SENDS_TIME_ZONE,
  }).format(date);
}

export function getBroadcastCounts(data, fallbackTotal = 0) {
  if (!data || typeof data !== "object") {
    return {
      ok: fallbackTotal,
      failed: 0,
      total: fallbackTotal,
    };
  }

  const results = Array.isArray(data.results) ? data.results : [];

  const ok = Number.isFinite(Number(data.ok))
    ? Number(data.ok)
    : Number.isFinite(Number(data.successes))
      ? Number(data.successes)
      : results.length
        ? results.filter((r) => r.ok).length
        : fallbackTotal;

  const failed = Number.isFinite(Number(data.failed))
    ? Number(data.failed)
    : Number.isFinite(Number(data.failures))
      ? Number(data.failures)
      : results.length
        ? results.length - ok
        : 0;

  return {
    ok,
    failed,
    total: ok + failed,
  };
}

function normalizePhoneDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

export function phonesMatch(a, b) {
  const da = normalizePhoneDigits(a);
  const db = normalizePhoneDigits(b);

  if (!da || !db) return false;

  return da === db || da.endsWith(db) || db.endsWith(da);
}

export function getResultReason(result, translation) {
  if (!result) return translation("Broadcast.feedback.unknownError");

  if (result.error) return String(result.error);
  if (result.reason) return String(result.reason);

  if (typeof result.data === "string" && result.data.trim()) {
    return result.data.trim();
  }

  if (result.data?.error) return String(result.data.error);
  if (result.data?.message) return String(result.data.message);
  if (result.data?.detail) return String(result.data.detail);

  if (result.status) {
    return translation("Broadcast.feedback.requestFailed", {
      status: result.status,
    });
  }

  return translation("Broadcast.feedback.unknownError");
}

export function getFailedRecipients(
  data,
  selectedUsers,
  channel,
  translation,
  locale,
) {
  if (!data || typeof data !== "object") return [];

  const results = Array.isArray(data.results) ? data.results : [];

  return results
    .filter((r) => !r.ok)
    .map((r) => {
      let matchedUser = null;

      if (channel === "teams") {
        matchedUser = selectedUsers.find(
          (u) => String(u.id) === String(r.userId),
        );
      } else {
        matchedUser =
          selectedUsers.find((u) => String(u.id) === String(r.userId)) ||
          selectedUsers.find((u) =>
            phonesMatch(u.phone_number || u.phoneNumber, r.recipient || r.to),
          ) ||
          selectedUsers.find(
            (u) =>
              r.whatsappBsuid &&
              String(u.whatsapp_bsuid || u.whatsappBsuid) ===
                String(r.whatsappBsuid),
          ) ||
          selectedUsers.find(
            (u) =>
              r.birdContactId &&
              String(u.bird_contact_id || u.birdContactId) ===
                String(r.birdContactId),
          );
      }

      const fallbackIdentifier =
        r.recipient ||
        r.to ||
        r.whatsappUsername ||
        r.whatsappBsuid ||
        r.birdContactId ||
        r.userId ||
        r.email ||
        translation("Broadcast.feedback.unknownRecipient");

      const label =
        matchedUser?.name ||
        matchedUser?.email ||
        matchedUser?.phone_number ||
        matchedUser?.whatsapp_username ||
        matchedUser?.whatsapp_bsuid ||
        fallbackIdentifier;

      const contact =
        channel === "teams"
          ? matchedUser?.email || r.userId || ""
          : matchedUser?.phone_number ||
            matchedUser?.whatsapp_username ||
            matchedUser?.whatsapp_bsuid ||
            r.to ||
            r.recipient ||
            r.whatsappBsuid ||
            r.birdContactId ||
            "";

      return {
        label,
        contact,
        reason: translateServerMessage(getResultReason(r, translation), locale),
      };
    });
}

export function formatFailedRecipients(
  failedRecipients,
  translation,
  maxToShow = 8,
) {
  if (!failedRecipients.length) return "";

  const visible = failedRecipients.slice(0, maxToShow);

  const lines = visible.map((r) => {
    const contact =
      r.contact && String(r.contact) !== String(r.label)
        ? ` (${r.contact})`
        : "";

    return `- ${r.label}${contact}: ${r.reason}`;
  });

  const hiddenCount = failedRecipients.length - visible.length;

  if (hiddenCount > 0) {
    lines.push(
      translation("Broadcast.feedback.andMore", { count: hiddenCount }),
    );
  }

  return `${translation("Broadcast.feedback.failedRecipients")}\n${lines.join("\n")}`;
}

export function formatBroadcastResultMessage({
  channel,
  action,
  ok,
  failed,
  note,
  failedRecipients = [],
  translation,
}) {
  const mainMessage = translation(`Broadcast.feedback.summary.${action}`, {
    channel: channel === "whatsapp" ? "WhatsApp" : "Teams",
    ok,
    failed,
  });
  const failureDetails = formatFailedRecipients(failedRecipients, translation);

  return [mainMessage, note, failureDetails].filter(Boolean).join("\n\n");
}

/* Resultado de um envio a grupos do Teams (#166). */
export function groupResultSummary(data, teamsGroups, translation, locale) {
  const results = Array.isArray(data?.results) ? data.results : [];
  const ok = results.filter((r) => r.ok).length;

  const failedLines = results
    .filter((r) => !r.ok)
    .map((r) => {
      const group = teamsGroups.find((g) => g.id === r.groupId);
      const name = group?.name || translation("Broadcast.groups.unnamed");

      return `- ${name}: ${translateServerMessage(r.error, locale) || translation("Common.error")}`;
    });

  return {
    ok,
    failed: results.length - ok,
    message: [
      translation("Broadcast.groups.sent.message", {
        ok,
        total: results.length,
      }),
      failedLines.join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}
