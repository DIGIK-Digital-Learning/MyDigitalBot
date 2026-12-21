"use client";

import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import styles from "../users.module.css";
import UsersPagination from "./UsersPagination";
import UsersTableRow from "./UsersTableRow";
import UsersTableSkeleton from "./UsersTableSkeleton";

/**
 * Contador do limite de utilizadores ("3 / 100").
 */
export function UsersUsageCounter({ translation, plan }) {
  return (
    <UsageCounter
      used={plan.usage?.users}
      limit={plan.limits?.users}
      label={translation("Plans.usage.usersLabel")}
      hint={translation("Plans.usage.usersHint")}
    />
  );
}

/* Cabeçalho, linhas (ou o skeleton) e paginação. */
export default function UsersTable({
  translation,
  loading,
  users,
  plan,
  selection,
  maxTags,
  weeklyUsage,
  assistants,
  list,
  onAssistantChange,
  onView,
  onEdit,
  onDelete,
}) {
  const weeklyHint = translation("Plans.usage.weeklyHint");

  return (
    <div className={styles.tableCard}>
      <div className={styles.table}>
        <div className={`${styles.row} ${styles.header}`}>
          <div className={styles.cellChk}>
            <label className={styles.chkWrap}>
              <input
                type="checkbox"
                checked={selection.allChecked}
                onChange={selection.toggleAll}
              />
              <span className={styles.chkFake} />
            </label>
          </div>
          <div className={styles.cellHead}>{translation("Users.list.name")}</div>
          <div className={styles.cellHead}>{translation("Users.list.phone")}</div>
          <div className={styles.cellHead} title={weeklyHint}>
            {translation("Users.list.thisWeek")}
          </div>
          <div className={styles.cellHead}>{translation("Users.list.tags")}</div>
          <div className={styles.cellHead}>{translation("Users.list.assistant")}</div>
          <div className={styles.cellHeadRight}>
            <UsersUsageCounter translation={translation} plan={plan} />
          </div>
        </div>

        {loading ? <UsersTableSkeleton /> : null}

        {!loading &&
          users.map((u, i) => (
            <UsersTableRow
              key={u.id}
              translation={translation}
              user={u}
              index={i}
              checked={selection.isSelected(u.id)}
              onToggle={selection.toggleOne}
              maxTags={maxTags}
              weeklyUsage={weeklyUsage}
              weeklyHint={weeklyHint}
              assistants={assistants}
              onAssistantChange={onAssistantChange}
              onView={onView}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
      </div>

      <UsersPagination translation={translation} list={list} />
    </div>
  );
}
