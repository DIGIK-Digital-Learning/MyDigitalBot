import styles from "../scheduled.module.css";

/*
 * Por baixo da tabela, quando ainda há sequências antigas por mostrar (#355)
 * ou quando não foi possível ir buscá-las.
 */
export default function ClosedChainsMore({ closedChains, translation }) {
  const { failed, hasMore, loadingMore, loadMore, retry } = closedChains;

  if (!failed && !hasMore) return null;

  return (
    <div className={styles.closedMore} role={failed ? "alert" : undefined}>
      <span>{translation(failed ? "History.error" : "History.hint")}</span>
      <button
        type="button"
        className={styles.secondaryButton}
        onClick={failed ? retry : loadMore}
        disabled={loadingMore}
      >
        {translation(
          loadingMore
            ? "History.loading"
            : failed
              ? "History.retry"
              : "History.more",
        )}
      </button>
    </div>
  );
}
