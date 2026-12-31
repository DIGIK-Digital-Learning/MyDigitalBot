import { useLocale } from "next-intl";
import Link from "next/link";
import { Download } from "lucide-react";

import RowAction from "@/app/components/RowAction/RowAction";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../media.module.css";
import {
  fileExtension,
  formatBytes,
  formatDate,
  mediaKind,
} from "../lib/media.helpers";
import InfoHint from "./InfoHint";

/* Os ficheiros, com o estado e os botões de descarregar e apagar. */
export default function MediaTable({
  items,
  deletingPath,
  onDelete,
  translation,
}) {
  const locale = useLocale();
  const { can, lock } = usePermissions();

  return (
    <div className={styles.tableCard}>
      <div className={styles.tableWrap}>
        <table className={styles.table} data-testid="media-table">
          <colgroup>
            <col />
            <col className={styles.colSize} />
            <col className={styles.colDate} />
            <col className={styles.colStatus} />
            <col className={styles.colAction} />
          </colgroup>

          <thead>
            <tr>
              <th>{translation("Media.table.file")}</th>
              <th className={styles.numeric}>
                {translation("Media.table.size")}
              </th>
              <th>{translation("Media.table.uploaded")}</th>
              <th>{translation("Media.table.status")}</th>
              <th aria-label={translation("Common.delete")} />
            </tr>
          </thead>

          <tbody>
            {items.map((item) => {
              const kind = mediaKind(item.contentType);

              return (
                <tr key={`${item.bucket}/${item.path}`}>
                  <td>
                    <div className={styles.fileCell}>
                      {kind === "image" && item.url ? (
                        <img
                          src={item.url}
                          alt=""
                          className={styles.thumb}
                          loading="lazy"
                        />
                      ) : (
                        <span className={styles.thumbPlaceholder}>
                          {fileExtension(item.name)}
                        </span>
                      )}

                      <div className={styles.fileText}>
                        <a
                          href={item.url || undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.fileLink}
                          title={item.name}
                        >
                          {item.name}
                        </a>
                        <span className={styles.fileMeta}>
                          {translation(`Media.type.${kind}`)}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td className={styles.numeric}>
                    {formatBytes(item.size, locale)}
                  </td>

                  <td>{formatDate(item.createdAt, locale)}</td>

                  <td>
                    {item.inUse ? (
                      <span className={styles.statusCell}>
                        {item.usedBy?.kind === "scheduled" ? (
                          <Link
                            href={`/broadcast/scheduled?view=${encodeURIComponent(item.usedBy.id)}`}
                            className={`${styles.inUse} ${styles.inUseLink}`}
                            title={translation("Media.openScheduled")}
                          >
                            {translation("Media.status.inUse")}
                          </Link>
                        ) : (
                          <span className={styles.inUse}>
                            {translation("Media.status.inUse")}
                          </span>
                        )}

                        <InfoHint text={translation("Media.inUseHint")} />
                      </span>
                    ) : (
                      <span className={styles.muted}>
                        {translation("Media.status.free")}
                      </span>
                    )}
                  </td>

                  <td className={styles.actionCell}>
                    {item.downloadUrl ? (
                      <a
                        href={item.downloadUrl}
                        className={styles.downloadButton}
                        aria-label={translation("Media.download", {
                          name: item.name,
                        })}
                        title={translation("Media.download", {
                          name: item.name,
                        })}
                      >
                        <Download size={16} aria-hidden />
                      </a>
                    ) : null}

                    <RowAction
                      kind="delete"
                      label={translation("Common.delete")}
                      onClick={() => onDelete(item)}
                      disabled={
                        item.inUse ||
                        deletingPath === item.path ||
                        !can(PERMISSIONS.MEDIA_EDIT)
                      }
                      title={
                        item.inUse
                          ? translation("Media.inUseHint")
                          : undefined
                      }
                      {...lock(PERMISSIONS.MEDIA_EDIT)}
                    />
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
