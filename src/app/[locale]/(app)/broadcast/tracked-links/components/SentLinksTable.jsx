import { useLocale } from "next-intl";
import { Fragment } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import NewBadge from "@/app/components/NewBadge/NewBadge";
import { RowActionLink } from "@/app/components/RowAction/RowAction";
import { rowClickHandler } from "@/app/components/RowAction/rowClick";

import styles from "../tracked-links.module.css";
import { formatDate } from "../lib/trackedLinks.helpers";

function getRateClass(rate) {
  const n = Number(rate || 0);
  if (n >= 70) return styles.rateGood;
  if (n <= 20) return styles.rateBad;
  return styles.rateNeutral;
}

/* Um grupo por link enviado; ao abrir, mostra cada envio. */
export default function SentLinksTable({
  links,
  expanded,
  onToggle,
  isNew,
  translation,
}) {
  const locale = useLocale();
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th aria-hidden />
            <th>{translation("TrackedLinks.table.label")}</th>
            <th>{translation("TrackedLinks.table.destination")}</th>
            <th>{translation("TrackedLinks.table.sends")}</th>
            <th>{translation("TrackedLinks.table.recipients")}</th>
            <th>{translation("TrackedLinks.table.clicked")}</th>
            <th>{translation("TrackedLinks.table.clickRate")}</th>
            <th>{translation("TrackedLinks.table.lastSent")}</th>
          </tr>
        </thead>

        <tbody>
          {links.map((link) => {
            const rowKey =
              link.id || `${link.label}\n${link.destinationUrl}`;
            const open = expanded.has(rowKey);

            return (
              <Fragment key={rowKey}>
                <tr
                  className={`${styles.rowClickable} ${
                    link.deleted ? styles.rowDeleted : ""
                  }`}
                  onClick={rowClickHandler(() => onToggle(rowKey))}
                >
                  <td className={styles.expandCell}>
                    <button
                      type="button"
                      className={styles.expandBtn}
                      aria-expanded={open}
                      aria-label={translation(
                        open
                          ? "TrackedLinks.hideSends"
                          : "TrackedLinks.showSends",
                        { label: link.label },
                      )}
                      onClick={() => onToggle(rowKey)}
                    >
                      {open ? (
                        <ChevronDown size={16} />
                      ) : (
                        <ChevronRight size={16} />
                      )}
                    </button>
                  </td>
                  <td>
                    <div className={styles.mainText}>
                      {link.label || "-"}
                      {!link.deleted && isNew(link.createdAt) ? (
                        <NewBadge />
                      ) : null}
                      {link.deleted ? (
                        <span className={styles.deletedTag}>
                          {translation("TrackedLinks.deleted")}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <div
                      className={styles.urlCell}
                      title={link.destinationUrl}
                    >
                      {link.destinationUrl || "-"}
                    </div>
                  </td>
                  <td className={styles.numberCell}>
                    {link.totals.sends}
                  </td>
                  <td className={styles.numberCell}>
                    {link.totals.recipients}
                  </td>
                  <td className={styles.numberCell}>
                    {link.totals.clicked}
                  </td>
                  <td className={getRateClass(link.totals.clickRate)}>
                    {link.totals.clickRate}%
                  </td>
                  <td>{formatDate(link.sends[0].createdAt, locale)}</td>
                </tr>

                {open
                  ? link.sends.map((send, index) => (
                      <tr
                        key={`${rowKey}-${send.sendGroupId || index}`}
                        className={`${styles.sendRow} ${
                          link.deleted ? styles.sendRowDeleted : ""
                        }`}
                      >
                        <td />
                        <td colSpan={2}>
                          <span className={styles.channelBadge}>
                            {send.channel || "-"}
                          </span>
                          <span className={styles.sendDate}>
                            {formatDate(send.createdAt, locale)}
                          </span>
                        </td>
                        <td>
                          {send.sendGroupId ? (
                            <RowActionLink
                              href={`/broadcast/tracked-links/detail?${new URLSearchParams(
                                { sendGroupId: send.sendGroupId },
                              ).toString()}`}
                              label={translation("TrackedLinks.view")}
                            />
                          ) : null}
                        </td>
                        <td className={styles.numberCell}>
                          {send.recipientCount}
                        </td>
                        <td className={styles.numberCell}>
                          {send.clickedCount}
                        </td>
                        <td className={getRateClass(send.clickRate)}>
                          {send.clickRate}%
                        </td>
                        <td />
                      </tr>
                    ))
                  : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
