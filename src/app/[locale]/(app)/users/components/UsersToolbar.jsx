"use client";

import { ChevronDown, Filter, Plus, Tag, Upload } from "lucide-react";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import styles from "../users.module.css";

/* Pesquisa, botão dos filtros, «Gerir tags» e o menu «Novo utilizador». */
export default function UsersToolbar({
  translation,
  query,
  onQueryChange,
  filterBtnRef,
  onToggleFilter,
  activeFilterCount,
  onOpenTags,
  createMenu,
  usersFull,
  plan,
  onCreate,
  onImport,
}) {
  const { can, lock } = usePermissions();

  return (
    <div className={styles.toolbarRow}>
      <div className={styles.searchWrap}>
        <span className={styles.searchIcon} aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
          >
            <circle cx="11" cy="11" r="7" strokeWidth="2" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth="2" />
          </svg>
        </span>
        <input
          className={styles.searchInputXL}
          placeholder={translation("Users.searchPlaceholder")}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label={translation("Users.searchPlaceholder")}
        />
      </div>
      <button
        type="button"
        ref={filterBtnRef}
        className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
        onClick={onToggleFilter}
        title={translation("Common.filter")}
      >
        <Filter size={16} /> <span>{translation("Common.filter")}</span>
        {activeFilterCount > 0 && (
          <span className={styles.filterBadge}>{activeFilterCount}</span>
        )}
      </button>

      {/* Right-side actions */}
      <div className={styles.toolbarRight}>
        <button
          type="button"
          className={`${styles.actionBtn} ${styles.actionBtnSecondary}`}
          onClick={onOpenTags}
          title={translation("Users.manageTags")}
          disabled={!can(PERMISSIONS.USERS_GROUPS)}
          {...lock(PERMISSIONS.USERS_GROUPS)}
        >
          <Tag size={16} /> <span>{translation("Users.manageTags")}</span>
        </button>
        <div className={styles.createMenuWrap} ref={createMenu.ref}>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
            onClick={() => createMenu.setOpen((v) => !v)}
            title={translation("Users.newUser")}
            disabled={!can([PERMISSIONS.USERS_EDIT, PERMISSIONS.USERS_IMPORT])}
            {...lock([PERMISSIONS.USERS_EDIT, PERMISSIONS.USERS_IMPORT])}
            aria-haspopup="menu"
            aria-expanded={createMenu.open}
          >
            <Plus size={16} />
            <span>{translation("Users.newUser")}</span>
            <ChevronDown size={16} />
          </button>

          {createMenu.open && (
            <div
              className={`${styles.createMenu} animateDropdownFadeDown`}
              role="menu"
            >
              <button
                type="button"
                className={styles.createMenuItem}
                role="menuitem"
                disabled={usersFull || !can(PERMISSIONS.USERS_EDIT)}
                title={
                  usersFull
                    ? translation("Plans.limits.users", {
                        plan: plan.info?.name ?? "",
                        limit: plan.limits.users,
                      })
                    : undefined
                }
                {...lock(PERMISSIONS.USERS_EDIT)}
                onClick={() => {
                  createMenu.setOpen(false);
                  onCreate();
                }}
              >
                <Plus size={16} />
                <span>{translation("Users.newUser")}</span>
              </button>

              <button
                type="button"
                className={styles.createMenuItem}
                role="menuitem"
                disabled={!can(PERMISSIONS.USERS_IMPORT)}
                {...lock(PERMISSIONS.USERS_IMPORT)}
                onClick={() => {
                  createMenu.setOpen(false);
                  onImport();
                }}
              >
                <Upload size={16} />
                <span>{translation("Users.importCsv")}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
