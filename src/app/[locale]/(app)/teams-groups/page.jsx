"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import { Skeleton, SkeletonTable } from "@/app/components/Skeleton/Skeleton";
import useOrganization from "@/app/hooks/useOrganization";

import TeamsGroupsTable from "./components/TeamsGroupsTable";
import useTeamsGroups from "./hooks/useTeamsGroups";
import styles from "./teams-groups.module.css";

/**
 * Chats de grupo e equipas do Teams onde o bot foi adicionado (#165). Cada
 * linha abre o detalhe com os membros e a conversa.
 */
export default function TeamsGroupsPage() {
  const { user } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const translation = useTranslations();

  const { items, loading, error } = useTeamsGroups(org?.id, orgLoading);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;

    return items.filter((item) =>
      String(item.name || "")
        .toLowerCase()
        .includes(term),
    );
  }, [items, q]);

  const activeCount = items.filter((item) => item.isActive).length;

  return (
    <div className={styles.screen}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>{translation("TeamsGroups.title")}</h1>
          <p className={styles.subtitle}>
            {translation("TeamsGroups.subtitle")}
          </p>
        </div>

        <div className={styles.stats}>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>
              {translation("TeamsGroups.totalGroups")}
            </div>
            <div className={styles.statValue}>
              {loading ? <Skeleton width={36} height={28} /> : items.length}
            </div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statLabel}>
              {translation("TeamsGroups.activeGroups")}
            </div>
            <div className={styles.statValue}>
              {loading ? <Skeleton width={36} height={28} /> : activeCount}
            </div>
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
            placeholder={translation("TeamsGroups.search")}
            className={styles.searchInput}
          />
        </div>
      </div>

      {loading && (
        <SkeletonTable columns={4} label={translation("TeamsGroups.loading")} />
      )}

      {!loading && error && <div className={styles.errorBox}>{error}</div>}

      {!loading && !error && filtered.length === 0 && (
        <div className={styles.emptyBox}>
          {translation(
            q.trim() ? "TeamsGroups.noMatches" : "TeamsGroups.empty",
          )}
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <TeamsGroupsTable items={filtered} />
      )}
    </div>
  );
}
