import {
  Skeleton,
  SkeletonHeader,
  SkeletonStatus,
  SkeletonText,
} from "@/app/components/Skeleton/Skeleton";
import styles from "./broadcast.module.css";

/**
 * O Enviar mensagem a carregar (loading.jsx), com a forma do primeiro passo:
 * os passos em cima e, no painel, o canal e os tipos de mensagem.
 */
export default function BroadcastSkeleton() {
  return (
    <SkeletonStatus className={styles.screen}>
      <SkeletonHeader />

      <div className={styles.steps}>
        <Skeleton width={130} height={26} radius={999} />
        <Skeleton width={210} height={26} radius={999} />
        <Skeleton width={80} height={26} radius={999} />
      </div>

      <div className={`${styles.panel} ${styles.startMenu}`}>
        <Skeleton width={210} height={45} radius={999} />

        <div className={styles.startGrid}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={styles.startCard}>
              <Skeleton width={42} height={42} radius={10} />
              <SkeletonText />
            </div>
          ))}
        </div>
      </div>
    </SkeletonStatus>
  );
}
