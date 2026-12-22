"use client";

import { SkeletonDetail } from "@/app/components/Skeleton/Skeleton";
import LoaderLink from "@/app/[locale]/(marketing)/components/TopLoader/LoaderLink";

import styles from "./detail.module.css";
import LinkClickTables from "../components/LinkClickTables";
import LinkDetailSummary from "../components/LinkDetailSummary";
import useTrackedLinkDetail from "../hooks/useTrackedLinkDetail";

/* Resultados de um envio com um link rastreado. */
export default function TrackedLinkDetailPage() {
  const { translation, loading, error, summary, clicked, notClicked } =
    useTrackedLinkDetail();

  return (
    <div className={styles.screen}>
      <div className={styles.topRow}>
        <LoaderLink href="/broadcast/tracked-links" className={styles.backBtn}>
          ← {translation("back")}
        </LoaderLink>
      </div>

      {loading && <SkeletonDetail stats={4} label={translation("loading")} />}

      {!loading && error && <div className={styles.errorBox}>{error}</div>}

      {!loading && !error && summary && (
        <>
          <LinkDetailSummary summary={summary} translation={translation} />

          <LinkClickTables
            clicked={clicked}
            notClicked={notClicked}
            translation={translation}
          />
        </>
      )}
    </div>
  );
}
