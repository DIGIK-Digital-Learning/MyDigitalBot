"use client";

import { Search } from "lucide-react";

import { SkeletonTable } from "@/app/components/Skeleton/Skeleton";

import styles from "./media.module.css";
import MediaTable from "./components/MediaTable";
import useMediaLibrary from "./hooks/useMediaLibrary";
import { formatBytes } from "./lib/media.helpers";

/**
 * Ficheiros carregados nas mensagens (imagens, PDF e vídeos), com o espaço
 * que ocupam. Um ficheiro usado numa mensagem por enviar não pode ser apagado.
 */
export default function MediaPage() {
  const {
    translation,
    items,
    filtered,
    totalBytes,
    q,
    setQ,
    loading,
    error,
    deletingPath,
    handleDelete,
  } = useMediaLibrary();

  return (
    <div className={styles.screen}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>{translation("Media.title")}</h1>
          <p className={styles.subtitle}>{translation("Media.subtitle")}</p>
        </div>

        <div className={styles.stats}>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>
              {translation("Media.totalSize")}
            </div>
            <div className={styles.statValue}>{formatBytes(totalBytes)}</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statLabel}>
              {translation("Media.totalFiles")}
            </div>
            <div className={styles.statValue}>{items.length}</div>
          </div>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <span className={styles.searchIcon}>
            <Search size={18} />
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={translation("Media.search")}
            className={styles.searchInput}
          />
        </div>
      </div>

      {loading && (
        <SkeletonTable columns={5} label={translation("Media.loading")} />
      )}

      {!loading && error && <div className={styles.errorBox}>{error}</div>}

      {!loading && !error && filtered.length === 0 && (
        <div className={styles.emptyBox}>
          {translation(q.trim() ? "Media.noMatches" : "Media.noFiles")}
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <MediaTable
          items={filtered}
          deletingPath={deletingPath}
          onDelete={handleDelete}
          translation={translation}
        />
      )}
    </div>
  );
}
