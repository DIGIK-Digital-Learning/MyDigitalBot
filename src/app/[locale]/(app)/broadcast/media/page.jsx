"use client";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { Search } from "lucide-react";
import { useLocale } from "next-intl";

import { SkeletonTable } from "@/app/components/Skeleton/Skeleton";

import styles from "./media.module.css";
import MediaTable from "./components/MediaTable";
import SpaceMeter, { SpaceNotice } from "./components/SpaceMeter";
import useMediaLibrary from "./hooks/useMediaLibrary";
import { formatBytes } from "./lib/media.helpers";

/**
 * Ficheiros carregados nas mensagens (imagens, PDF e vídeos), com o espaço
 * que ocupam e o que ainda há. Um ficheiro usado numa mensagem por enviar não pode ser apagado.
 */
export default function MediaPage() {
  const {
    translation,
    items,
    filtered,
    totalBytes,
    space,
    q,
    setQ,
    loading,
    error,
    deletingPath,
    handleDelete,
  } = useMediaLibrary();
  const { can } = usePermissions();
  const locale = useLocale();

  return (
    <div className={styles.screen}>
      <PageHeader
        title={translation("Media.title")}
        subtitle={translation("Media.subtitle")}
      >
        <div className={styles.stats}>
          {space ? (
            <SpaceMeter space={space} translation={translation} />
          ) : (
            <div className={styles.statCard}>
              <div className={styles.statLabel}>
                {translation("Media.totalSize")}
              </div>
              <div className={styles.statValue}>{formatBytes(totalBytes, locale)}</div>
            </div>
          )}

          <div className={styles.statCard}>
            <div className={styles.statLabel}>
              {translation("Media.totalFiles")}
            </div>
            <div className={styles.statValue}>{items.length}</div>
          </div>
        </div>
      </PageHeader>

      {space && (
        <SpaceNotice
          space={space}
          canDelete={can(PERMISSIONS.MEDIA_EDIT)}
          translation={translation}
        />
      )}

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
