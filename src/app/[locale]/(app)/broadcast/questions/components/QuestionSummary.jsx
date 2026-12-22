import { useLocale } from "next-intl";
import styles from "../questions.module.css";
import {
  formatDateTime,
  hasOptions,
  percentOf,
} from "../lib/questionDetail.helpers";

/* Resumo da pergunta: datas, números e a distribuição das respostas. */
export default function QuestionSummary({ summary, distribution, translation }) {
  const locale = useLocale();
  const isQuiz = summary.kind === "quiz";
  const isOpen = summary.kind === "open";

  const metaParts = [
    translation(`Questions.kind.${summary.kind}`),
    `${translation("Questions.detail.sentAt")}: ${formatDateTime(summary.sentAt, locale)}`,
    `${translation("Questions.detail.expiresAt")}: ${formatDateTime(summary.expiresAt, locale)}`,
    ...(isOpen
      ? [
          `${translation("Questions.detail.aiEvaluation")}: ${translation(
            summary.aiEvaluation
              ? "Questions.detail.aiOn"
              : "Questions.detail.aiOff",
          )}`,
        ]
      : []),
  ];

  return (
    <div className={styles.detailPanel}>
      <h1 className={styles.detailTitle}>{summary.body}</h1>
      <p className={styles.detailMeta}>{metaParts.join(" · ")}</p>

      <dl className={styles.statRow} data-testid="question-stats">
        <div className={styles.stat}>
          <dt>{translation("Questions.detail.recipients")}</dt>
          <dd>{summary.recipientCount}</dd>
        </div>
        <div className={styles.stat}>
          <dt>{translation("Questions.detail.answered")}</dt>
          <dd>{summary.answeredCount}</dd>
        </div>
        <div className={styles.stat}>
          <dt>{translation("Questions.detail.responseRate")}</dt>
          <dd>{summary.responseRate}%</dd>
        </div>
        {isQuiz ? (
          <div className={styles.stat}>
            <dt>{translation("Questions.detail.correctRate")}</dt>
            <dd>
              {summary.correctRate}%
              <span className={styles.statNote}>
                {" "}
                {translation("Questions.detail.correctOf", {
                  correct: summary.correctCount,
                  answered: summary.answeredCount,
                })}
              </span>
            </dd>
          </div>
        ) : null}
        {isOpen ? (
          <div className={styles.stat}>
            <dt>{translation("Questions.detail.toReview")}</dt>
            <dd
              className={
                summary.reviewNeededCount > 0 ? styles.reviewCount : ""
              }
            >
              {summary.reviewNeededCount}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className={styles.detailBlocks}>
        {isOpen ? (
          <div className={styles.detailBlock}>
            <div className={styles.blockLabel}>
              {translation("Questions.detail.expectedAnswer")}
            </div>
            <div className={styles.expectedAnswer}>
              {summary.expectedAnswer || "-"}
            </div>
          </div>
        ) : null}

        <div className={styles.detailBlock}>
          <div className={styles.blockLabel}>
            {translation(
              hasOptions(summary)
                ? "Questions.detail.options"
                : "Questions.detail.verdictsTitle",
            )}
          </div>
          <table
            className={styles.distribution}
            data-testid="question-distribution"
          >
            <tbody>
              {distribution.map((row) => (
                <tr key={row.key}>
                  <td className={styles.distributionLabel}>
                    {row.label}
                    {row.correct ? (
                      <span className={styles.correctTag}>
                        {translation("Questions.detail.correctOption")}
                      </span>
                    ) : null}
                  </td>
                  <td className={styles.numeric}>{row.count}</td>
                  <td className={`${styles.numeric} ${styles.muted}`}>
                    {percentOf(row.count, summary.answeredCount)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
