import { useMemo } from "react";
import { Search } from "lucide-react";

import PillSelect from "@/app/components/PillSelect/PillSelect";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { QUESTION_KINDS } from "@/lib/whatsapp/question";

import styles from "../questions.module.css";
import { KIND_FILTER_ALL } from "../lib/questions.helpers";
import { PILL_STYLE } from "./pillStyle";

/* Pesquisa, tipo, datas de envio e o botão de exportar. */
export default function QuestionsToolbar({
  filters,
  exporting,
  exportDisabled,
  onExport,
  translation,
}) {
  const { can, lock } = usePermissions();
  const {
    q,
    setQ,
    kindFilter,
    setKindFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    hasFilters,
    clearFilters,
  } = filters;

  const kindOptions = useMemo(
    () => [
      { value: KIND_FILTER_ALL, label: translation("Questions.filters.allKinds") },
      ...QUESTION_KINDS.map((kind) => ({
        value: kind,
        label: translation(`Questions.kind.${kind}`),
      })),
    ],
    [translation],
  );

  return (
    <div className={styles.toolbar}>
      <div className={styles.searchWrap}>
        <span className={styles.searchIcon}>
          <Search size={18} />
        </span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={translation("Questions.search")}
          className={styles.searchInput}
        />
      </div>

      <PillSelect
        value={kindFilter}
        options={kindOptions}
        onChange={(value) => setKindFilter(value)}
        placeholder={translation("Questions.filters.allKinds")}
        className={styles.kindFilter}
        menuWidth={220}
        style={PILL_STYLE}
      />

      <div className={styles.dateRange}>
        <span className={styles.dateLabel}>
          {translation("Questions.filters.sentBetween")}
        </span>
        <input
          type="date"
          value={dateFrom}
          max={dateTo || undefined}
          onChange={(e) => setDateFrom(e.target.value)}
          className={styles.dateInput}
          aria-label={translation("Questions.filters.from")}
        />
        <span className={styles.dateLabel}>
          {translation("Questions.filters.and")}
        </span>
        <input
          type="date"
          value={dateTo}
          min={dateFrom || undefined}
          onChange={(e) => setDateTo(e.target.value)}
          className={styles.dateInput}
          aria-label={translation("Questions.filters.to")}
        />
      </div>

      {hasFilters ? (
        <button
          type="button"
          className={styles.clearButton}
          onClick={clearFilters}
        >
          {translation("Questions.filters.clear")}
        </button>
      ) : null}

      <button
        type="button"
        className={`${styles.clearButton} ${styles.exportButton}`}
        onClick={onExport}
        disabled={
          exportDisabled ||
          exporting ||
          !can(PERMISSIONS.QUESTIONS_EXPORT)
        }
        {...lock(PERMISSIONS.QUESTIONS_EXPORT)}
      >
        {translation(
          exporting ? "Questions.export.exporting" : "Questions.export.button",
        )}
      </button>
    </div>
  );
}
