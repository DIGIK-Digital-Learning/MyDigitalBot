import { SkeletonHeader } from "@/app/components/Skeleton/Skeleton";

import AnalyticsSkeleton from "./components/AnalyticsSkeleton";
import styles from "./analytics.module.css";

export default function Loading() {
  return (
    <main className={styles.page}>
      <SkeletonHeader action />
      <AnalyticsSkeleton />
    </main>
  );
}
