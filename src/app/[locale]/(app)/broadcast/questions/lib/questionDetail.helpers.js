import { dateLocale } from "@/i18n/dateLocale";
import { VERDICTS } from "@/lib/questions/verdicts";

/* Regras puras do detalhe de uma pergunta. */

export const ANSWER_FILTER_ALL = "all";

/* Nome, email ou telemóvel do contacto contêm o termo. */
export function matchesContact(item, term) {
  if (!term) return true;

  return [item.name, item.email, item.phoneNumber].some((value) =>
    String(value || "")
      .toLowerCase()
      .includes(term),
  );
}

export function formatDateTime(value, locale) {
  if (!value) return "-";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleString(dateLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function percentOf(count, total) {
  if (!total) return 0;
  return Math.round((count / total) * 1000) / 10;
}

export function personLine(item, fallback) {
  return item.name || item.email || item.phoneNumber || fallback;
}

/* O detalhe com o veredicto de uma resposta corrigido. */
export function applyVerdict(current, answerId, adminVerdict) {
  const nextAnswered = current.answered.map((row) =>
    row.answerId === answerId
      ? {
          ...row,
          adminVerdict,
          effectiveVerdict: adminVerdict || row.verdict || null,
          reviewNeeded: false,
        }
      : row,
  );

  /* A distribuição de veredictos segue a correção. */
  const verdicts = {
    completa: 0,
    parcial: 0,
    incompleta: 0,
    semVeredicto: 0,
  };
  for (const row of nextAnswered) {
    if (VERDICTS.includes(row.effectiveVerdict))
      verdicts[row.effectiveVerdict] += 1;
    else verdicts.semVeredicto += 1;
  }

  return {
    ...current,
    answered: nextAnswered,
    summary: {
      ...current.summary,
      verdicts,
      reviewNeededCount: nextAnswered.filter((row) => row.reviewNeeded)
        .length,
    },
  };
}

/*
 * Linhas da distribuição: opções (quiz e sondagem) ou veredictos
 * (pergunta aberta), com contagem e percentagem das respostas.
 */
export function buildDistribution({ summary, verdictLabel }) {
  if (!summary) return [];

  if (hasOptions(summary)) {
    return (summary.options || []).map((option, index) => ({
      key: `option-${index}`,
      label: option.label,
      correct: summary.kind === "quiz" && Boolean(option.correct),
      count: summary.optionCounts?.[index] ?? 0,
    }));
  }

  const v = summary.verdicts || {};
  return [...VERDICTS, "semVeredicto"].map((verdict) => ({
    key: verdict,
    label: verdictLabel(verdict === "semVeredicto" ? null : verdict),
    correct: false,
    count: v[verdict] ?? 0,
  }));
}

/* Quiz e sondagem têm opções; a pergunta aberta tem veredictos. */
export function hasOptions(summary) {
  return summary?.kind === "quiz" || summary?.kind === "survey";
}

/* A chave da resposta no filtro: a mesma da distribuição. */
export function answerKey(item, withOptions) {
  if (withOptions) {
    return item.optionIndex != null ? `option-${item.optionIndex}` : null;
  }

  return VERDICTS.includes(item.effectiveVerdict)
    ? item.effectiveVerdict
    : "semVeredicto";
}
