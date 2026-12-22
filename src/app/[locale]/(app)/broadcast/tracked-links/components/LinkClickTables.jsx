import { useLocale } from "next-intl";
import styles from "../detail/detail.module.css";
import { formatDateTime, personLine } from "../lib/trackedLinks.helpers";

/* Quem clicou no link e quem ainda não clicou. */
export default function LinkClickTables({ clicked, notClicked, translation }) {
  const locale = useLocale();
  return (
    <>
      <div className={styles.section}>
        <div className={styles.sectionTitle}>{translation("clicked")}</div>

        {clicked.length === 0 ? (
          <div className={styles.emptyBox}>
            {translation("noClickedUsers")}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{translation("recipient")}</th>
                  <th>{translation("email")}</th>
                  <th>{translation("phone")}</th>
                  <th>{translation("clicks")}</th>
                  <th>{translation("firstClick")}</th>
                  <th>{translation("lastClick")}</th>
                </tr>
              </thead>
              <tbody>
                {clicked.map((item) => (
                  <tr key={item.trackedLinkId}>
                    <td className={styles.strongCell}>
                      {personLine(item, translation("unknownRecipient"))}
                    </td>
                    <td>{item.email || "-"}</td>
                    <td>{item.phoneNumber || "-"}</td>
                    <td>{item.clickCount}</td>
                    <td>{formatDateTime(item.firstClickAt, locale)}</td>
                    <td>{formatDateTime(item.lastClickAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className={styles.section}>
        <div className={styles.sectionTitle}>
          {translation("notClicked")}
        </div>

        {notClicked.length === 0 ? (
          <div className={styles.emptyBox}>
            {translation("allClickedUsers")}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{translation("recipient")}</th>
                  <th>{translation("email")}</th>
                  <th>{translation("phone")}</th>
                  <th>{translation("sentAt")}</th>
                </tr>
              </thead>
              <tbody>
                {notClicked.map((item) => (
                  <tr key={item.trackedLinkId}>
                    <td className={styles.strongCell}>
                      {personLine(item, translation("unknownRecipient"))}
                    </td>
                    <td>{item.email || "-"}</td>
                    <td>{item.phoneNumber || "-"}</td>
                    <td>{formatDateTime(item.createdAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
