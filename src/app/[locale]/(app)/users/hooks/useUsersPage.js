"use client";

import { useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext.jsx";
import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import useCollaboratorWeeklyUsage from "@/app/hooks/useCollaboratorWeeklyUsage";
import useOrganization from "@/app/hooks/useOrganization";
import usePlanLimitPrompt from "@/app/hooks/usePlanLimitPrompt";
import usePlanLimits from "@/app/hooks/usePlanLimits";

import { normalizeUser } from "../lib/users.helpers";
import useCompactTags from "./useCompactTags";
import useDismissableMenu from "./useDismissableMenu";
import useLatestRef from "./useLatestRef";
import usePersistedView from "./usePersistedView";
import useUserActions from "./useUserActions";
import useUserSelection from "./useUserSelection";
import useUsersFilters from "./useUsersFilters";
import useUsersList from "./useUsersList";
import useUsersReferenceData from "./useUsersReferenceData";

/**
 * Estado do ecrã de Utilizadores: junta os hooks por assunto e o estado dos
 * modais. A página só compõe o que este hook devolve.
 */
export default function useUsersPage() {
  const translation = useTranslations();
  const { user, loading: authLoading } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const confirm = useConfirm();
  const promptPlanLimit = usePlanLimitPrompt();
  const showAlert = useAlert();
  const showAlertRef = useLatestRef(showAlert);

  const orgId = org?.id;
  const ready = !authLoading && !orgLoading;
  const defaultPhoneCode = org?.default_phone_country_code || "+351";

  const maxTags = useCompactTags();
  const [view] = usePersistedView();

  /*
   * Limite de utilizadores do plano: contador "3 / 100" por cima da lista e
   * "Novo utilizador" (criar um) desativado quando a conta está cheia. O
   * Importar CSV fica ativo: também atualiza os que já existem, e o servidor
   * recusa, linha a linha, só os novos que passem o limite.
   */
  const {
    plan: planInfo,
    limits: planLimits,
    usage: planUsage,
    reload: reloadPlanUsage,
  } = usePlanLimits(orgId);
  const usersFull =
    planLimits?.users != null &&
    planUsage?.users != null &&
    planUsage.users >= planLimits.users;

  /*
   * Mensagens de cada colaborador esta semana, por canal (100 em cada).
   * Só o administrador vê estes números; o colaborador recebe apenas o
   * aviso quando passa o limite.
   */
  const weeklyUsage = useCollaboratorWeeklyUsage(orgId);

  const reference = useUsersReferenceData({ orgId, ready, translation, showAlertRef });
  const list = useUsersList({
    orgId,
    ready,
    translation,
    showAlertRef,
    reloadPlanUsage,
  });

  const normalized = useMemo(() => list.users.map(normalizeUser), [list.users]);
  const filters = useUsersFilters(normalized);
  const selection = useUserSelection(filters.visible);

  const assistantsById = useMemo(() => {
    const m = new Map();
    (reference.assistants || []).forEach((a) => m.set(String(a.id), a));
    return m;
  }, [reference.assistants]);

  /* Modais e menus. */
  const createMenu = useDismissableMenu();
  const [filterOpen, setFilterOpen] = useState(false);
  const filterBtnRef = useRef(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isTagsOpen, setIsTagsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState(null);

  const actions = useUserActions({
    orgId,
    translation,
    showAlert,
    confirm,
    promptPlanLimit,
    refreshUsers: list.refreshUsers,
    onCreated: () => setIsCreateOpen(false),
  });

  async function openCreateUserModal() {
    if (!orgId) {
      await showAlert({
        title: translation("Users.alerts.noOrg.title"),
        message: translation("Users.alerts.noOrg.message"),
        tone: "warning",
      });

      return;
    }

    setIsCreateOpen(true);
  }

  function openEditFor(u) {
    setEditingUser(u);
    setEditOpen(true);
  }

  function openViewFor(u) {
    setViewingUser(u);
    setViewOpen(true);
  }

  /* Do detalhe passa para a edição do mesmo utilizador. */
  function editFromView() {
    setViewOpen(false);
    if (viewingUser) {
      setEditingUser(viewingUser);
      setEditOpen(true);
    }
  }

  async function handleImported() {
    await list.refreshUsers();

    await showAlert({
      title: translation("Users.alerts.importSuccess.title"),
      message: translation("Users.alerts.importSuccess.message"),
      tone: "success",
    });
  }

  return {
    translation,
    org,
    orgId,
    defaultPhoneCode,
    /* A tabela mostra o skeleton até chegar a primeira lista (e ao mudar de página). */
    tableLoading: !ready || (Boolean(orgId) && list.usersLoading),
    view,
    maxTags,
    plan: { info: planInfo, limits: planLimits, usage: planUsage, usersFull },
    weeklyUsage,
    assistants: reference.assistants,
    assistantsById,
    tags: reference.tags,
    setTags: reference.setTags,
    list,
    filters,
    selection,
    actions,
    menus: {
      createMenu,
      filterOpen,
      setFilterOpen,
      filterBtnRef,
    },
    modals: {
      isCreateOpen,
      openCreate: openCreateUserModal,
      closeCreate: () => setIsCreateOpen(false),
      isImportOpen,
      openImport: () => setIsImportOpen(true),
      closeImport: () => setIsImportOpen(false),
      handleImported,
      isTagsOpen,
      openTags: () => setIsTagsOpen(true),
      closeTags: () => setIsTagsOpen(false),
      editOpen,
      editingUser,
      openEditFor,
      closeEdit: () => setEditOpen(false),
      viewOpen,
      viewingUser,
      openViewFor,
      closeView: () => setViewOpen(false),
      editFromView,
    },
  };
}
