import { useLocale } from "next-intl";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { VERDICTS } from "@/lib/questions/verdicts";

import styles from "../questions.module.css";
import { formatDateTime, personLine } from "../lib/questionDetail.helpers";

/*
 * Quem respondeu e o quê. Nas perguntas abertas, o veredicto da IA pode ser
 * corrigido à mão.
 */
export default function AnsweredSection({
  kind,
  items,
  total,
  savingId,
  onChangeVerdict,
  verdictLabel,
  translation,
}) {
  const locale = useLocale();
  const { can, lock } = usePermissions();
  const isQuiz = kind === "quiz";
  const isOpen = kind === "open";

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>
        {translation("Questions.detail.answeredCount", {
          count: items.length,
        })}
      </h2>

      {items.length === 0 ? (
        <div className={styles.emptyBox}>
          {translation(
            total === 0
              ? "Questions.detail.noAnswers"
              : "Questions.detail.filters.noMatches",
          )}
        </div>
      ) : (
        <div className={styles.tableCard}>
          <div className={styles.tableWrap}>
            <table
              className={styles.detailTable}
              data-testid="answered-table"
            >
              <thead>
                <tr>
                  <th>{translation("Questions.detail.table.contact")}</th>
                  <th>{translation("Questions.detail.table.phone")}</th>
                  <th>{translation("Questions.detail.table.answer")}</th>
                  {isQuiz ? (
                    <th>{translation("Questions.detail.table.result")}</th>
                  ) : null}
                  {isOpen ? (
                    <th>
                      {translation("Questions.detail.table.verdict")}
                    </th>
                  ) : null}
                  <th>
                    {translation("Questions.detail.table.answeredAt")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.answerId}>
                    <td className={styles.strongCell}>
                      {personLine(item, `#${item.userId}`)}
                    </td>
                    <td>{item.phoneNumber || "-"}</td>
                    <td className={styles.answerCell}>
                      {item.answerText || item.optionLabel || "-"}
                      {isOpen && item.aiFeedback ? (
                        <div className={styles.feedbackText}>
                          {translation("Questions.detail.table.feedback")}
                          : {item.aiFeedback}
                        </div>
                      ) : null}
                    </td>
                    {isQuiz ? (
                      <td
                        className={
                          item.isCorrect
                            ? styles.resultRight
                            : styles.resultWrong
                        }
                      >
                        {translation(
                          item.isCorrect
                            ? "Questions.detail.right"
                            : "Questions.detail.wrong",
                        )}
                      </td>
                    ) : null}
                    {isOpen ? (
                      <td>
                        <div className={styles.verdictCell}>
                          <select
                            className={styles.verdictSelect}
                            aria-label={translation(
                              "Questions.detail.table.verdict",
                            )}
                            value={item.adminVerdict || ""}
                            disabled={
                              savingId === item.answerId ||
                              !can(PERMISSIONS.QUESTIONS_REVIEW)
                            }
                            {...lock(PERMISSIONS.QUESTIONS_REVIEW)}
                            onChange={(e) =>
                              onChangeVerdict(item, e.target.value)
                            }
                          >
                            <option value="">
                              {translation(
                                "Questions.detail.useAiVerdict",
                              )}
                            </option>
                            {VERDICTS.map((verdict) => (
                              <option key={verdict} value={verdict}>
                                {verdictLabel(verdict)}
                              </option>
                            ))}
                          </select>
                          <span className={styles.subtle}>
                            {translation(
                              "Questions.detail.table.aiVerdict",
                              { verdict: verdictLabel(item.verdict) },
                            )}
                            {item.reviewNeeded ? (
                              <>
                                {" · "}
                                <span className={styles.reviewCount}>
                                  {translation(
                                    "Questions.detail.reviewNeeded",
                                  )}
                                </span>
                              </>
                            ) : null}
                          </span>
                        </div>
                      </td>
                    ) : null}
                    <td className={styles.nowrap}>
                      {formatDateTime(item.answeredAt, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
