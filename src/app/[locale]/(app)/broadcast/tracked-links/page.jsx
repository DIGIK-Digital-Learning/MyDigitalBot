"use client";

import { Search } from "lucide-react";

import Pagination from "@/app/components/Pagination/Pagination";
import { SkeletonTable } from "@/app/components/Skeleton/Skeleton";

import CreateLinkModal from "./components/CreateLinkModal";
import LinksStats from "./components/LinksStats";
import SavedLinksSection from "./components/SavedLinksSection";
import SentLinksTable from "./components/SentLinksTable";
import useTrackedLinks from "./hooks/useTrackedLinks";
import styles from "./tracked-links.module.css";

/**
 * Links Rastreados, em duas partes:
 * - Links criados: os que contam para os 100 do plano, com o ✕ e o "Novo";
 * - Links enviados: um grupo por link (nome + destino) com os totais e, ao
 *   abrir, cada envio. Um link eliminado fica com outra cor; criado outra
 *   vez, o grupo volta à cor normal. As estatísticas nunca se perdem.
 */
export default function TrackedLinksPage() {
  const {
    translation,
    orgId,
    loading,
    error,
    isNew,
    reload,
    deleteLink,
    createOpen,
    setCreateOpen,
    createdLinks,
    createdCount,
    createdLimit,
    createdFull,
    sentCount,
    q,
    setQ,
    showDeleted,
    setShowDeleted,
    expanded,
    toggle,
    filtered,
    visible,
    page,
    totalPages,
    setPage,
    pageSize,
    setPageSize,
  } = useTrackedLinks();

  return (
    <div className={styles.screen}>
      <LinksStats
        createdCount={createdCount}
        createdLimit={createdLimit}
        createdFull={createdFull}
        sentCount={sentCount}
        translation={translation}
      />

      {orgId ? (
        <SavedLinksSection
          links={createdLinks}
          loading={loading}
          isNew={isNew}
          onDelete={deleteLink}
          onCreate={() => setCreateOpen(true)}
          full={createdFull}
          limit={createdLimit}
        />
      ) : null}

      <CreateLinkModal
        orgId={orgId}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={reload}
      />

      <section className={styles.sentSection}>
        <div>
          <h2 className={styles.savedTitle}>
            {translation("TrackedLinks.sent.title")}
          </h2>
          <p className={styles.subtitle}>
            {translation("TrackedLinks.sent.description")}
          </p>
        </div>

        <div className={styles.toolbarRow}>
          <div className={styles.searchWrap}>
            <span className={styles.searchIcon}>
              <Search size={18} />
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={translation("TrackedLinks.search")}
              className={styles.searchInput}
            />
          </div>

          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={showDeleted}
              onChange={(e) => setShowDeleted(e.target.checked)}
            />
            {translation("TrackedLinks.showDeleted")}
          </label>
        </div>

        {loading && (
          <SkeletonTable
            columns={7}
            label={translation("TrackedLinks.loading")}
          />
        )}

        {!loading && error && <div className={styles.errorBox}>{error}</div>}

        {!loading && !error && filtered.length === 0 && (
          <div className={styles.emptyBox}>
            {translation("TrackedLinks.noLinks")}
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className={styles.tableCard}>
            <SentLinksTable
              links={visible}
              expanded={expanded}
              onToggle={toggle}
              isNew={isNew}
              translation={translation}
            />

            <Pagination
              page={page}
              pageSize={pageSize}
              total={filtered.length}
              sizes={[10, 20, 50]}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              summary={translation("TrackedLinks.pagination", {
                page,
                pages: totalPages,
                total: filtered.length,
              })}
            />
          </div>
        )}
      </section>
    </div>
  );
}
