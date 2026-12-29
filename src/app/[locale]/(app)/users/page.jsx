"use client";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import CreateUserModal from "./components/CreateUserModal";
import EditUserModal from "./components/EditUserModal";
import FilterMenu from "./components/FilterMenu";
import ImportUsersModal from "./components/ImportUsersModal/ImportUsersModal";
import ManageTagsModal from "./components/ManageTagsModal/ManageTagsModal";
import QuickActionsBar from "./components/QuickActions/QuickActions";
import UsersActiveFilters from "./components/UsersActiveFilters";
import UsersTable, { UsersUsageCounter } from "./components/UsersTable";
import UsersToolbar from "./components/UsersToolbar";
import ViewUserModal from "./components/ViewUserModal";
import useUsersPage from "./hooks/useUsersPage";
import styles from "./users.module.css";

/**
 * Utilizadores da organização: lista paginada com pesquisa, filtros, ações
 * em massa e os modais de criar, importar, ver, editar e gerir tags.
 */
export default function UsersPage() {
  const page = useUsersPage();
  const { translation, orgId, filters, selection, menus, modals, actions } = page;

  return (
    <div className={styles.usersScreen}>
      <PageHeader
        title={translation("Users.pageTitle")}
        subtitle={translation("Users.pageSubtitle")}
      />

      <UsersToolbar
        translation={translation}
        query={filters.query}
        onQueryChange={filters.setQuery}
        filterBtnRef={menus.filterBtnRef}
        onToggleFilter={() => menus.setFilterOpen((v) => !v)}
        activeFilterCount={filters.activeFilterCount}
        onOpenTags={modals.openTags}
        createMenu={menus.createMenu}
        usersFull={page.plan.usersFull}
        plan={page.plan}
        onCreate={modals.openCreate}
        onImport={modals.openImport}
      />

      {selection.selectedCount > 0 && (
        <QuickActionsBar
          count={selection.selectedCount}
          assistants={page.assistants}
          tags={page.tags}
          selectedIds={selection.selectedIds}
          orgId={orgId}
          onDone={page.list.refreshUsers}
          clearSelection={selection.clearSelection}
        />
      )}

      <UsersActiveFilters
        translation={translation}
        tags={page.tags}
        assistants={page.assistants}
        filters={filters}
      />

      {/*
        Contador do limite de utilizadores ("3 / 100"). Na lista fica dentro
        do cabeçalho da tabela, à altura de "Assistente". Na vista de cartões
        (sem cabeçalho) e nos ecrãs pequenos (onde o cabeçalho se esconde),
        fica numa linha por cima, encostado à direita.
      */}
      <div
        className={`${styles.usageRow} ${
          page.view === "list" ? styles.usageRowNoHeader : ""
        }`}
      >
        <UsersUsageCounter translation={translation} plan={page.plan} />
      </div>

      {page.view === "list" && (
        <UsersTable
          translation={translation}
          loading={page.tableLoading}
          users={filters.visible}
          plan={page.plan}
          selection={selection}
          maxTags={page.maxTags}
          weeklyUsage={page.weeklyUsage}
          assistants={page.assistants}
          list={page.list}
          onAssistantChange={actions.changeAssistant}
          onView={modals.openViewFor}
          onEdit={modals.openEditFor}
          onDelete={actions.deleteUser}
        />
      )}

      {/* Popover filter */}
      <FilterMenu
        open={menus.filterOpen}
        anchorEl={menus.filterBtnRef.current}
        tags={page.tags}
        assistants={page.assistants}
        selectedTagIds={filters.selectedTagIds}
        setSelectedTagIds={filters.setSelectedTagIds}
        selectedAssistantIds={filters.selectedAssistantIds}
        setSelectedAssistantIds={filters.setSelectedAssistantIds}
        onClose={() => menus.setFilterOpen(false)}
        onClear={filters.clearFilters}
      />

      {/* Modals */}
      <CreateUserModal
        isOpen={modals.isCreateOpen}
        onClose={modals.closeCreate}
        onCreateUser={actions.createUser}
        assistants={page.assistants}
        defaultPhoneCode={page.defaultPhoneCode}
      />

      <ImportUsersModal
        isOpen={modals.isImportOpen}
        onClose={modals.closeImport}
        orgId={orgId}
        assistants={page.assistants}
        defaultPhoneCode={page.defaultPhoneCode}
        onImported={modals.handleImported}
      />

      {orgId && (
        <ManageTagsModal
          isOpen={modals.isTagsOpen}
          orgId={page.org.id}
          tags={page.tags}
          setTags={page.setTags}
          onClose={modals.closeTags}
        />
      )}

      {orgId && (
        <EditUserModal
          open={modals.editOpen}
          user={modals.editingUser}
          orgId={orgId}
          assistants={page.assistants}
          onDelete={actions.deleteUser}
          onClose={modals.closeEdit}
          onSaved={async () => {
            await page.list.refreshUsers();
          }}
          defaultPhoneCode={page.defaultPhoneCode}
        />
      )}

      {orgId && (
        <ViewUserModal
          open={modals.viewOpen}
          onClose={modals.closeView}
          user={modals.viewingUser}
          orgId={orgId}
          onEdit={modals.editFromView}
          assistantsById={page.assistantsById}
        />
      )}
    </div>
  );
}
