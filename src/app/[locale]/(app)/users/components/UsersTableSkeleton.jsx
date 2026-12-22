import { Skeleton, SkeletonStatus, SkeletonText } from "@/app/components/Skeleton/Skeleton";

import styles from "../users.module.css";

/* Linhas a carregar, com as mesmas colunas da lista. */
export default function UsersTableSkeleton() {
  return (
    <SkeletonStatus>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className={`${styles.row} ${i % 2 ? styles.rowAlt : ""}`}>
          <div className={styles.cellChk}>
            <Skeleton width={16} height={16} radius={4} />
          </div>
          <div className={styles.cellName}>
            <Skeleton width={34} height={34} radius="50%" />
            <SkeletonText />
          </div>
          <div className={styles.cellPhone}>
            <Skeleton width="70%" />
          </div>
          <div className={styles.cellWeek}>
            <Skeleton width="60%" />
          </div>
          <div className={styles.cellTags}>
            <Skeleton width={64} height={22} radius={999} />
          </div>
          <div className={styles.cellAssistant}>
            <Skeleton width="80%" height={30} radius={999} />
          </div>
          <div className={styles.cellKebab} />
        </div>
      ))}
    </SkeletonStatus>
  );
}
