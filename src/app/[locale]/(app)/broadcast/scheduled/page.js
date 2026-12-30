"use client";

import styles from "./scheduled.module.css";
import UsageCounter from "@/app/components/UsageCounter/UsageCounter";
import Pagination from "@/app/components/Pagination/Pagination";

import { canDeleteItem, canEditItem } from "./lib/scheduled.helpers";
import useScheduledPage from "./hooks/useScheduledPage";

import ScheduledHeader from "./components/ScheduledHeader";
import ScheduledStats from "./components/ScheduledStats";
import ScheduledFilters from "./components/ScheduledFilters";
import ScheduledTable from "./components/ScheduledTable";
import ClosedChainsMore from "./components/ClosedChainsMore";
import ScheduledViewModal from "./components/ScheduledViewModal";
import ScheduledEditModal from "./components/ScheduledEditModal";
import ChainStepEditModal from "./components/ChainStepEditModal";

/*
 * «Mensagens agendadas»: a lista das agendadas e das sequências, com as
 * janelas para ver e editar. O estado e as ações estão nos hooks.
 */
export default function ScheduledPage() {
  const {
    t,
    usageTranslation,
    planLimits,
    planUsage,
    isNewScheduled,
    list,
    closedChains,
    filters,
    modals,
    actions,
    expandedChains,
    toggleChain,
  } = useScheduledPage();

  return (
    <div className={styles.scheduledScreen}>
      <ScheduledHeader translation={t} />

      <ScheduledStats translation={t} stats={filters.stats} />

      <ScheduledFilters
        translation={t}
        search={filters.search}
        onSearchChange={filters.setSearch}
        channelFilter={filters.channelFilter}
        channelOptions={filters.channelOptions}
        onChannelChange={filters.setChannelFilter}
        statusFilter={filters.statusFilter}
        statusOptions={filters.statusOptions}
        onStatusChange={filters.setStatusFilter}
        dateFilter={filters.dateFilter}
        onDateChange={filters.setDateFilter}
        onClearDate={() => filters.setDateFilter("")}
        usage={
          <UsageCounter
            used={planUsage?.scheduledMessages}
            limit={planLimits?.scheduledMessages}
            label={usageTranslation("scheduledLabel")}
            hint={usageTranslation("scheduledHint")}
          />
        }
      />

      {list.error ? <div className={styles.errorBox}>{list.error}</div> : null}

      <ScheduledTable
        loading={
          list.loading ||
          (closedChains.loading && filters.filteredItems.length === 0)
        }
        translation={t}
        filteredItems={filters.pageItems}
        openViewModal={modals.openViewModal}
        openEditModal={modals.openEditModal}
        canEditItem={canEditItem}
        handleDelete={actions.handleDelete}
        canDeleteItem={canDeleteItem}
        deletingId={actions.deletingId}
        isNew={isNewScheduled}
        expandedChains={expandedChains}
        onToggleChain={toggleChain}
        onCloseChain={actions.handleCloseChain}
        closingChainId={actions.closingChainId}
        onRemoveStep={actions.handleRemoveStep}
        removingStepKey={actions.removingStepKey}
        onEditStep={modals.openStepModal}
        footer={
          <Pagination
            page={filters.page}
            pageSize={filters.pageSize}
            total={filters.filteredItems.length}
            sizes={[6, 12, 24]}
            onPageChange={filters.setPage}
            onPageSizeChange={filters.setPageSize}
            summary={t("pagination", {
              page: filters.page,
              pages: filters.totalPages,
              total: filters.filteredItems.length,
            })}
          />
        }
      />

      {list.loading ? null : (
        <ClosedChainsMore closedChains={closedChains} translation={t} />
      )}

      {modals.selectedItem ? (
        <ScheduledViewModal
          selectedItem={modals.selectedItem}
          orgUsers={list.orgUsers}
          translation={t}
          isViewModalOpen={modals.isViewModalOpen}
          closeViewModal={modals.closeViewModal}
          canEditItem={canEditItem}
          openEditModal={modals.openEditModal}
          canDeleteItem={canDeleteItem}
          handleDelete={actions.handleDelete}
        />
      ) : null}

      {modals.editingItem ? (
        <ScheduledEditModal
          item={modals.editingItem}
          orgUsers={list.orgUsers}
          usersLoading={list.usersLoading}
          translation={t}
          isEditModalOpen={modals.isEditModalOpen}
          closeEditModal={modals.closeEditModal}
          onSave={actions.handleSaveEdit}
          saving={actions.saving}
        />
      ) : null}

      {modals.editingStep ? (
        <ChainStepEditModal
          key={`${modals.editingStep.item.id}:${modals.editingStep.step.index}`}
          step={modals.editingStep.step}
          isOpen={modals.isStepModalOpen}
          onClose={modals.closeStepModal}
          onSave={actions.handleSaveStep}
          saving={actions.savingStep}
          charLimit={planLimits?.messageChars ?? null}
          translation={t}
        />
      ) : null}
    </div>
  );
}
