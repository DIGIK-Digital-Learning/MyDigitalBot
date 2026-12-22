/* Regras puras da lista das perguntas: datas, filtros e textos. */

import { dateLocale } from "@/i18n/dateLocale";

export const KIND_FILTER_ALL = "all";

export function formatDate(value, locale) {
  if (!value) return "-";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleDateString(dateLocale(locale));
}

/* Dia local no formato do input de data (AAAA-MM-DD), para comparar. */
export function toDateInputValue(value) {
  if (!value) return "";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/* Textos das folhas do Excel, já traduzidos. */
export function buildExportLabels(translation) {
  return {
    ...translation.raw("Questions.export.columns"),
    kind: translation.raw("Questions.kind"),
    verdicts: translation.raw("Questions.detail.verdicts"),
  };
}

export function detailHref(item) {
  return (
    `/broadcast/questions/detail?` +
    new URLSearchParams({ questionId: String(item.id) })
  );
}

export function filterQuestions(items, { q, kindFilter, dateFrom, dateTo }) {
  const term = q.trim().toLowerCase();

  return items.filter((item) => {
    if (term && !String(item.body || "").toLowerCase().includes(term)) {
      return false;
    }

    if (kindFilter !== KIND_FILTER_ALL && item.kind !== kindFilter) {
      return false;
    }

    /* Intervalo de datas de envio, inclusivo nas duas pontas. */
    if (dateFrom || dateTo) {
      const sentDay = toDateInputValue(item.sentAt);
      if (!sentDay) return false;
      if (dateFrom && sentDay < dateFrom) return false;
      if (dateTo && sentDay > dateTo) return false;
    }

    return true;
  });
}

/* Só as perguntas (e respostas) que estão na lista, com os filtros. */
export function exportRowsFor(data, shownItems) {
  const shown = new Set(shownItems.map((item) => String(item.id)));

  return {
    questions: (data.questions || []).filter((row) =>
      shown.has(String(row.id)),
    ),
    answers: (data.answers || []).filter((row) =>
      shown.has(String(row.questionId)),
    ),
  };
}

/* O resultado de uma pergunta, em texto, ou null sem respostas. */
export function resultText(item, translation) {
  if (!item.answeredCount) return null;

  if (item.kind === "quiz") {
    return translation("Questions.correctRate", { rate: item.correctRate });
  }

  /* Sondagem: escolhas por opção. */
  if (item.kind === "survey") {
    return (item.options || [])
      .map(
        (option, index) =>
          `${option.label}: ${item.optionCounts?.[index] ?? 0}`,
      )
      .join(" · ");
  }

  const v = item.verdicts || {};
  return translation("Questions.verdictSummary", {
    completa: v.completa || 0,
    parcial: v.parcial || 0,
    incompleta: v.incompleta || 0,
  });
}
