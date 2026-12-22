import { useLocale } from "next-intl";
import styles from "../questions.module.css";
import { formatDateTime, personLine } from "../lib/questionDetail.helpers";

/* Quem recebeu a pergunta e ainda não respondeu. */
export default function NotAnsweredSection({ items, total, translation }) {
  const locale = useLocale();
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>
        {translation("Questions.detail.notAnsweredCount", {
          count: items.length,
        })}
      </h2>

      {items.length === 0 ? (
        <div className={styles.emptyBox}>
          {translation(
            total === 0
              ? "Questions.detail.allAnswered"
              : "Questions.detail.filters.noMatches",
          )}
        </div>
      ) : (
        <div className={styles.tableCard}>
          <div className={styles.tableWrap}>
            <table className={styles.detailTable}>
              <thead>
                <tr>
                  <th>{translation("Questions.detail.table.contact")}</th>
                  <th>{translation("Questions.detail.table.phone")}</th>
                  <th>{translation("Questions.detail.table.sentAt")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.userId}>
                    <td className={styles.strongCell}>
                      {personLine(item, `#${item.userId}`)}
                    </td>
                    <td>{item.phoneNumber || "-"}</td>
                    <td className={styles.nowrap}>
                      {formatDateTime(item.sentAt, locale)}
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
