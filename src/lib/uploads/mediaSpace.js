import { dateLocale } from "@/i18n/dateLocale";

const MB = 1024 * 1024;

/* A partir de que parte do espaço se avisa. */
export const SPACE_HIGH = 0.8;
export const SPACE_CRITICAL = 0.95;

/**
 * Espaço da organização para mostrar: percentagem e nível ("ok", "high",
 * "critical" ou "full"). A percentagem arredonda para baixo, para só dizer
 * 100% quando está mesmo cheio. Null sem um limite conhecido.
 */
export function mediaSpace(usage) {
  const used = Math.max(Number(usage?.usedBytes) || 0, 0);
  const limit = Number(usage?.limitBytes) || 0;
  if (limit <= 0) return null;

  const share = Math.min(used / limit, 1);
  const percent = used > 0 ? Math.max(Math.floor(share * 100), 1) : 0;
  const level =
    share >= 1
      ? "full"
      : share >= SPACE_CRITICAL
        ? "critical"
        : share >= SPACE_HIGH
          ? "high"
          : "ok";

  return { used, limit, share, percent, level };
}

/** Bytes que faltam para os ficheiros caberem; 0 se cabem ou sem limite. */
export function missingMediaSpace(usage, files) {
  const space = mediaSpace(usage);
  if (!space) return 0;

  const adding = files.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
  return Math.max(space.used + adding - space.limit, 0);
}

/** "1,8 MB". `roundUp` para o que falta, que nunca pode aparecer a menos. */
export function formatMegabytes(bytes, locale, { roundUp = false } = {}) {
  const tenths = (Number(bytes) || 0) / (MB / 10);
  const value = (roundUp ? Math.ceil(tenths) : Math.round(tenths)) / 10;

  return `${value.toLocaleString(dateLocale(locale), { maximumFractionDigits: 1 })} MB`;
}
