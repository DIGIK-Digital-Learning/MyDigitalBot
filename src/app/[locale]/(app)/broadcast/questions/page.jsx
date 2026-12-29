"use client";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import { SkeletonTable } from "@/app/components/Skeleton/Skeleton";

import styles from "./questions.module.css";
import QuestionsTable from "./components/QuestionsTable";
import QuestionsToolbar from "./components/QuestionsToolbar";
import useQuestions from "./hooks/useQuestions";

/**
 * Lista das perguntas enviadas (quiz, sondagem e pergunta aberta) com os
 * totais de respostas. Cada linha abre o detalhe.
 */
export default function QuestionsPage() {
  const {
    translation,
    items,
    filtered,
    toReviewTotal,
    loading,
    error,
    exporting,
    handleExport,
    filters,
  } = useQuestions();

  return (
    <div className={styles.screen}>
      <PageHeader
        title={translation("Questions.title")}
        subtitle={translation("Questions.subtitle")}
      >
        <div className={styles.stats}>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>
              {translation("Questions.totalQuestions")}
            </div>
            <div className={styles.statValue}>{items.length}</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statLabel}>
              {translation("Questions.toReview")}
            </div>
            <div className={styles.statValue}>{toReviewTotal}</div>
          </div>
        </div>
      </PageHeader>

      <QuestionsToolbar
        filters={filters}
        exporting={exporting}
        exportDisabled={loading || Boolean(error) || !filtered.length}
        onExport={handleExport}
        translation={translation}
      />

      {loading && (
        <SkeletonTable columns={4} label={translation("Questions.loading")} />
      )}

      {!loading && error && <div className={styles.errorBox}>{error}</div>}

      {!loading && !error && filtered.length === 0 && (
        <div className={styles.emptyBox}>
          {translation(
            filters.hasFilters ? "Questions.noMatches" : "Questions.noQuestions",
          )}
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <QuestionsTable items={filtered} translation={translation} />
      )}
    </div>
  );
}
