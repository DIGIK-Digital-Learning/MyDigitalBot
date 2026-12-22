import { Search } from "lucide-react";

import PillSelect from "@/app/components/PillSelect/PillSelect";

import styles from "../questions.module.css";
import { PILL_STYLE } from "./pillStyle";

/* Pesquisa por contacto e filtro por resposta. */
export default function AnswersToolbar({ filters, translation }) {
  const {
    q,
    setQ,
    answerFilter,
    setAnswerFilter,
    answerOptions,
    hasFilters,
    clearFilters,
  } = filters;

  return (
    <div className={styles.toolbar}>
      <div className={styles.searchWrap}>
        <span className={styles.searchIcon}>
          <Search size={18} />
        </span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={translation("Questions.detail.filters.search")}
          aria-label={translation("Questions.detail.filters.search")}
          className={styles.searchInput}
        />
      </div>

      <PillSelect
        value={answerFilter}
        options={answerOptions}
        onChange={(value) => setAnswerFilter(value)}
        placeholder={translation("Questions.detail.filters.allAnswers")}
        className={styles.answerFilter}
        menuWidth={260}
        style={PILL_STYLE}
      />

      {hasFilters ? (
        <button
          type="button"
          className={styles.clearButton}
          onClick={clearFilters}
        >
          {translation("Questions.filters.clear")}
        </button>
      ) : null}
    </div>
  );
}
