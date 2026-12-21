"use client";

import { useTranslations } from "next-intl";

import styles from "../../teams-groups.module.css";

/* Membros lidos no Teams; os que são colaboradores levam uma etiqueta. */
export default function GroupMembers({ members, membersState }) {
  const translation = useTranslations();

  return (
    <section className={styles.card}>
      <h2 className={styles.cardTitle}>
        {translation("TeamsGroups.detail.members")}
        {membersState === "ready" ? (
          <span className={styles.count}>{members.length}</span>
        ) : null}
      </h2>

      {membersState === "loading" && (
        <p className={styles.muted}>
          {translation("TeamsGroups.detail.membersLoading")}
        </p>
      )}

      {membersState === "failed" && (
        <p className={styles.muted}>
          {translation("TeamsGroups.detail.membersFailed")}
        </p>
      )}

      {membersState === "removed" && (
        <p className={styles.muted}>
          {translation("TeamsGroups.detail.membersRemoved")}
        </p>
      )}

      {membersState === "ready" && members.length === 0 && (
        <p className={styles.muted}>
          {translation("TeamsGroups.detail.noMembers")}
        </p>
      )}

      {membersState === "ready" && members.length > 0 && (
        <ul className={styles.memberList}>
          {members.map((member) => (
            <li key={member.id} className={styles.memberRow}>
              <div className={styles.memberText}>
                <span className={styles.memberName}>
                  {member.name || member.email || "-"}
                </span>
                {member.email ? (
                  <span className={styles.meta}>{member.email}</span>
                ) : null}
              </div>
              {member.userId ? (
                <span className={styles.tag}>
                  {translation("TeamsGroups.detail.colleague")}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
