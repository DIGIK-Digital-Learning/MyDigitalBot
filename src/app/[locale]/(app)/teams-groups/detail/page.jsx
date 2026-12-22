"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import { SkeletonDetail } from "@/app/components/Skeleton/Skeleton";
import useOrganization from "@/app/hooks/useOrganization";

import { groupTypeKey } from "../lib/teamsGroups.helpers";
import styles from "../teams-groups.module.css";
import GroupConversation from "./components/GroupConversation";
import GroupMembers from "./components/GroupMembers";
import GroupSettingsForm from "./components/GroupSettingsForm";
import useTeamsGroupDetail from "./hooks/useTeamsGroupDetail";

/**
 * Um grupo do Teams (#165): nome e assistente que responde, membros lidos no
 * Teams e as últimas mensagens trocadas com o bot.
 */
export default function TeamsGroupDetailPage() {
  const searchParams = useSearchParams();
  const groupId = searchParams.get("groupId") || "";

  const { user } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const translation = useTranslations();

  const detail = useTeamsGroupDetail(groupId, org?.id, orgLoading);
  const { group, loading, error } = detail;

  return (
    <div className={styles.screen}>
      <Link href="/teams-groups" className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden />
        {translation("TeamsGroups.detail.back")}
      </Link>

      {loading && (
        <SkeletonDetail stats={0} label={translation("TeamsGroups.loading")} />
      )}

      {!loading && error && <div className={styles.errorBox}>{error}</div>}

      {!loading && !error && group && (
        <>
          <div className={styles.headerLeft}>
            <h1 className={styles.title}>
              {group.name || translation("TeamsGroups.unnamed")}
            </h1>
            <p className={styles.subtitle}>
              {translation(
                `TeamsGroups.type.${groupTypeKey(group.conversationType)}`,
              )}
              {" · "}
              {group.isActive
                ? translation("TeamsGroups.status.active")
                : translation("TeamsGroups.status.removed")}
            </p>
          </div>

          {!group.isActive && (
            <div className={styles.noticeBox}>
              {translation("TeamsGroups.detail.removedNotice")}
            </div>
          )}

          <GroupSettingsForm
            nameDraft={detail.nameDraft}
            onNameChange={detail.setNameDraft}
            assistantDraft={detail.assistantDraft}
            onAssistantChange={detail.setAssistantDraft}
            assistants={detail.assistants}
            saving={detail.saving}
            hasChanges={detail.hasChanges}
            onSubmit={detail.handleSave}
          />

          <div className={styles.detailGrid}>
            <GroupMembers
              members={detail.members}
              membersState={detail.membersState}
            />
            <GroupConversation messages={detail.messages} />
          </div>
        </>
      )}
    </div>
  );
}
