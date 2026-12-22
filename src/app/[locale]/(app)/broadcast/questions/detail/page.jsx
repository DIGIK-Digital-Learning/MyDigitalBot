"use client";

import Link from "next/link";

import { SkeletonDetail } from "@/app/components/Skeleton/Skeleton";

import styles from "../questions.module.css";
import AnsweredSection from "../components/AnsweredSection";
import AnswersToolbar from "../components/AnswersToolbar";
import NotAnsweredSection from "../components/NotAnsweredSection";
import QuestionSummary from "../components/QuestionSummary";
import useQuestionDetail from "../hooks/useQuestionDetail";

/**
 * Resultados de uma pergunta: resumo, distribuição das respostas, quem
 * respondeu (com correção manual do veredicto nas perguntas abertas) e
 * quem não respondeu.
 */
export default function QuestionDetailPage() {
  const {
    translation,
    loading,
    error,
    summary,
    distribution,
    answered,
    notAnswered,
    shownAnswered,
    shownNotAnswered,
    savingId,
    changeVerdict,
    verdictLabel,
    filters,
  } = useQuestionDetail();

  return (
    <div className={styles.screen}>
      <div>
        <Link href="/broadcast/questions" className={styles.backLink}>
          ← {translation("Questions.detail.back")}
        </Link>
      </div>

      {loading && (
        <SkeletonDetail label={translation("Questions.detail.loading")} />
      )}

      {!loading && error && <div className={styles.errorBox}>{error}</div>}

      {!loading && !error && summary && (
        <>
          <QuestionSummary
            summary={summary}
            distribution={distribution}
            translation={translation}
          />

          <AnswersToolbar filters={filters} translation={translation} />

          <AnsweredSection
            kind={summary.kind}
            items={shownAnswered}
            total={answered.length}
            savingId={savingId}
            onChangeVerdict={changeVerdict}
            verdictLabel={verdictLabel}
            translation={translation}
          />

          {filters.hasAnswerFilter ? null : (
            <NotAnsweredSection
              items={shownNotAnswered}
              total={notAnswered.length}
              translation={translation}
            />
          )}
        </>
      )}
    </div>
  );
}
