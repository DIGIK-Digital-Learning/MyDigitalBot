import AudienceTabs from "./AudienceTabs";
import GroupsPanel from "./GroupsPanel";
import RecipientsPanel from "./RecipientsPanel";

/*
 * Quem se pode escolher: colaboradores ou, na mensagem em branco do Teams,
 * grupos do Teams (#166).
 */
export default function RecipientsColumn({
  channel,
  recipients,
  groups,
  translation,
}) {
  return (
    <>
      {channel === "teams" && (
        <AudienceTabs
          audience={groups.audience}
          canUseGroups={groups.canUseGroups}
          blockedReason={
            /* Sem grupos ligados, não há nada para explicar. */
            groups.blockedReason && groups.teamsGroups.length
              ? translation(
                  groups.blockedReason === "onlyBlank"
                    ? "Broadcast.groups.onlyBlank"
                    : `Broadcast.groups.${groups.blockedReason}.message`,
                )
              : null
          }
          onChooseUsers={() => groups.setAudience("users")}
          onChooseGroups={groups.chooseGroupAudience}
          translation={translation}
        />
      )}

      {groups.isGroupAudience ? (
        <GroupsPanel
          groups={groups.filteredGroups}
          q={groups.groupQuery}
          setQ={groups.setGroupQuery}
          selected={groups.selectedGroups}
          toggleOne={groups.toggleGroup}
          toggleAll={groups.toggleAllGroups}
          allSelected={groups.allGroupsSelected}
          translation={translation}
        />
      ) : (
        <RecipientsPanel
          filterBtnRef={recipients.filterBtnRef}
          filterOpen={recipients.filterOpen}
          setFilterOpen={recipients.setFilterOpen}
          activeFilterCount={recipients.activeFilterCount}
          allTags={recipients.allTags}
          assistantsList={recipients.assistantsList}
          selectedTagIds={recipients.selectedTagIds}
          setSelectedTagIds={recipients.setSelectedTagIds}
          selectedAssistantIds={recipients.selectedAssistantIds}
          setSelectedAssistantIds={recipients.setSelectedAssistantIds}
          q={recipients.q}
          setQ={recipients.setQ}
          filtered={recipients.filtered}
          selected={recipients.selected}
          toggleOne={recipients.toggleOne}
          toggleAllCurrent={recipients.toggleAllCurrent}
          allOnPageSelected={recipients.allOnPageSelected}
          channel={channel}
          translation={translation}
          loading={recipients.usersLoading}
        />
      )}
    </>
  );
}
