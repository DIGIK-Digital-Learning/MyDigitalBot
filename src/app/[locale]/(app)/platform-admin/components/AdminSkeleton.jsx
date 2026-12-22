import { Skeleton, SkeletonRows, SkeletonStatus } from "@/app/components/Skeleton/Skeleton";

import styles from "../admin.module.css";

/* Duas secções a carregar, como as tabelas das organizações e dos planos. */
export default function AdminSkeleton({ label }) {
  return (
    <SkeletonStatus className={styles.page} label={label}>
      {[4, 6].map((rows) => (
        <section key={rows} className={styles.section}>
          <div className={styles.skeletonHeading}>
            <Skeleton width="30%" height={18} />
            <Skeleton width="55%" />
          </div>
          <div className={styles.tableWrap}>
            <SkeletonRows rows={rows} columns={5} />
          </div>
        </section>
      ))}
    </SkeletonStatus>
  );
}
