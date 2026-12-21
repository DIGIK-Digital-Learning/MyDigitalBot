import PillSelect from "@/app/components/PillSelect/PillSelect";

import styles from "../users.module.css";

const PAGE_SIZES = [50, 100, 200];

/* «Página x de y», utilizadores por página, anterior e seguinte. */
export default function UsersPagination({ translation, list }) {
  const { page, pageSize, totalPages, totalUsers } = list;

  return (
    <div className={styles.pagination}>
      <div className={styles.paginationLeft}>
        <span>
          {translation("Users.pagination.summary", {
            page,
            totalPages,
            totalUsers,
          })}
        </span>
      </div>

      <div className={styles.paginationRight}>
        <PillSelect
          value={pageSize}
          options={PAGE_SIZES.map((count) => ({
            value: count,
            label: translation("Users.pagination.perPage", { count }),
          }))}
          onChange={list.changePageSize}
        />

        <button
          type="button"
          className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
          onClick={list.previousPage}
          disabled={page === 1}
        >
          {translation("Users.pagination.previous")}
        </button>

        <button
          type="button"
          className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
          onClick={list.nextPage}
          disabled={page >= totalPages}
        >
          {translation("Users.pagination.next")}
        </button>
      </div>
    </div>
  );
}
