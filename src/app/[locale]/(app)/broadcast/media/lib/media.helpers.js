/* Textos e tipos dos ficheiros da multimédia. */

import { dateLocale } from "@/i18n/dateLocale";
import { formatMegabytes } from "@/lib/uploads/mediaSpace";

export function formatDate(value, locale) {
  if (!value) return "-";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleDateString(dateLocale(locale));
}

export function formatBytes(bytes, locale) {
  const n = Number(bytes) || 0;

  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;

  return formatMegabytes(n, locale);
}

export function fileExtension(name) {
  const parts = String(name || "").split(".");

  return parts.length > 1 ? parts.pop().slice(0, 4).toUpperCase() : "";
}

export function mediaKind(contentType) {
  const type = String(contentType || "");

  if (type.startsWith("image/")) return "image";
  if (type === "application/pdf") return "pdf";
  if (type.startsWith("video/")) return "video";

  return "other";
}
