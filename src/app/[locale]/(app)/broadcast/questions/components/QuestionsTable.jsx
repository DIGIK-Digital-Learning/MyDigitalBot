import { useLocale } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";

import styles from "../questions.module.css";
import { detailHref, formatDate, resultText } from "../lib/questions.helpers";

/* As perguntas enviadas, com os totais; a linha abre o detalhe. */
export default function QuestionsTable({ items, translation }) {
  const locale = useLocale();
  const router = useRouter();

  /*
   * A linha inteira abre o detalhe com um clique simples. Cliques com
   * modificadores ficam para a ligação da pergunta, que o browser trata
   * como qualquer outra (nova aba, etc.).
   */
  function openDetail(event, item) {
    if (event.defaultPrevented) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    router.push(detailHref(item));
  }

  return (
    <div className={styles.tableCard}>
      <div className={styles.tableWrap}>
        <table className={styles.table} data-testid="questions-table">
          <colgroup>
            <col />
            <col className={styles.colAnswers} />
            <col className={styles.colRate} />
            <col className={styles.colResult} />
          </colgroup>

          <thead>
            <tr>
              <th>{translation("Questions.table.question")}</th>
              <th className={styles.numeric}>
                {translation("Questions.table.answered")}
              </th>
              <th className={styles.numeric}>
                {translation("Questions.table.responseRate")}
              </th>
              <th>{translation("Questions.table.result")}</th>
            </tr>
          </thead>

          <tbody>
            {items.map((item) => {
              const result = resultText(item, translation);

              return (
                <tr
                  key={item.id}
                  className={styles.row}
                  onClick={(event) => openDetail(event, item)}
                >
                  <td>
                    <div className={styles.questionCell}>
                      <Link
                        href={detailHref(item)}
                        className={styles.questionLink}
                        title={item.body}
                      >
                        {item.body}
                      </Link>
                      <span className={styles.questionMeta}>
                        {translation(`Questions.kind.${item.kind}`)}
                        {" · "}
                        {translation("Questions.sentOn", {
                          date: formatDate(item.sentAt, locale),
                        })}
                      </span>
                    </div>
                  </td>

                  <td className={styles.numeric}>
                    {translation("Questions.answersOf", {
                      answered: item.answeredCount,
                      recipients: item.recipientCount,
                    })}
                  </td>

                  <td className={styles.numeric}>{item.responseRate}%</td>

                  <td>
                    <div className={styles.resultCell}>
                      {result ? (
                        <span>{result}</span>
                      ) : (
                        <span className={styles.muted}>-</span>
                      )}
                      {item.reviewNeededCount > 0 ? (
                        <span className={styles.reviewCount}>
                          {translation("Questions.reviewCount", {
                            count: item.reviewNeededCount,
                          })}
                        </span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
