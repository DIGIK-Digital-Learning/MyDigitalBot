"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";

import {
  formatDate,
  groupDetailHref,
  groupTypeKey,
} from "../lib/teamsGroups.helpers";
import styles from "../teams-groups.module.css";

/* Tabela dos grupos; cada linha abre o detalhe. */
export default function TeamsGroupsTable({ items }) {
  const locale = useLocale();
  const router = useRouter();
  const translation = useTranslations();

  const groupName = (item) => item.name || translation("TeamsGroups.unnamed");

  /*
   * A linha inteira abre o detalhe com um clique simples. Cliques com
   * modificadores ficam para a ligação do nome (nova aba, etc.).
   */
  function openDetail(event, item) {
    if (event.defaultPrevented) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    router.push(groupDetailHref(item));
  }

  return (
    <div className={styles.tableCard}>
      <div className={styles.tableWrap}>
        <table className={styles.table} data-testid="teams-groups-table">
          <colgroup>
            <col />
            <col className={styles.colAssistant} />
            <col className={styles.colDate} />
            <col className={styles.colStatus} />
          </colgroup>

          <thead>
            <tr>
              <th>{translation("TeamsGroups.table.group")}</th>
              <th>{translation("TeamsGroups.table.assistant")}</th>
              <th>{translation("TeamsGroups.table.lastMessage")}</th>
              <th>{translation("TeamsGroups.table.status")}</th>
            </tr>
          </thead>

          <tbody>
            {items.map((item) => (
              <tr
                key={item.id}
                className={styles.row}
                onClick={(event) => openDetail(event, item)}
              >
                <td>
                  <div className={styles.nameCell}>
                    <Link
                      href={groupDetailHref(item)}
                      className={styles.nameLink}
                      title={groupName(item)}
                    >
                      {groupName(item)}
                    </Link>
                    <span className={styles.meta}>
                      {translation(
                        `TeamsGroups.type.${groupTypeKey(item.conversationType)}`,
                      )}
                    </span>
                  </div>
                </td>

                <td>
                  {item.assistantName || (
                    <span className={styles.muted}>-</span>
                  )}
                </td>

                <td>
                  {item.lastMessageAt ? (
                    formatDate(item.lastMessageAt, locale)
                  ) : (
                    <span className={styles.muted}>
                      {translation("TeamsGroups.never")}
                    </span>
                  )}
                </td>

                <td>
                  {item.isActive ? (
                    translation("TeamsGroups.status.active")
                  ) : (
                    <span className={styles.removed}>
                      {translation("TeamsGroups.status.removed")}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
