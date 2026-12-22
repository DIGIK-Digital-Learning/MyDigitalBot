"use client";

import { createUser, deleteUser, updateUser } from "../lib/users.api";
import { rowAssistantPatch } from "../lib/users.helpers";

/**
 * Criar, apagar e mudar o assistente de um utilizador, com os avisos de
 * sucesso e de erro. Depois de cada mudança volta a pedir a lista.
 */
export default function useUserActions({
  orgId,
  translation,
  showAlert,
  confirm,
  promptPlanLimit,
  refreshUsers,
  onCreated,
}) {
  async function createOne({
    userName,
    phoneCode,
    phoneNational,
    email,
    assistantId,
    assistantIds,
    teamsAadObjectId,
    teamsFromId,
  }) {
    if (!orgId) {
      await showAlert({
        title: translation("Users.alerts.noOrg.title"),
        message: translation("Users.alerts.noOrg.message"),
        tone: "warning",
      });

      return {
        ok: false,
        error: translation("Users.alerts.noOrg.message"),
      };
    }

    try {
      const result = await createUser({
        organizationId: orgId,
        name: userName,
        email: email || null,
        assistantId,
        assistantIds,
        phoneCountryCode: phoneCode,
        phoneNational,
        teamsAadObjectId: teamsAadObjectId || null,
        teamsFromId: teamsFromId || null,
      });

      if (!result.ok) {
        const err = result.data;

        /* Limite do plano: aviso com o botão "Atualizar plano". */
        if (!(await promptPlanLimit(err))) {
          await showAlert({
            title: translation("Users.alerts.createUserFailed.title"),
            message: translation("Users.alerts.createUserFailed.message"),
            tone: "danger",
          });
        }

        return {
          ok: false,
          code: err?.code ?? null,
          error: err?.error || "Failed to create user.",
        };
      }

      await refreshUsers();
      onCreated();

      return { ok: true };
    } catch (err) {
      console.warn("[Users] create user error:", err);

      await showAlert({
        title: translation("Users.alerts.createUserFailed.title"),
        message: translation("Users.alerts.createUserFailed.message"),
        tone: "danger",
      });

      return {
        ok: false,
        error: err?.message || "Failed to create user.",
      };
    }
  }

  /* Devolve se o utilizador foi mesmo apagado. */
  async function deleteOne(u) {
    const ok = await confirm({
      title: translation("Users.confirmDeleteTitle", { name: u.name }),
      message: translation("Users.confirmDeleteMessage"),
      confirmText: translation("Common.delete"),
      cancelText: translation("Common.cancel"),
      tone: "danger",
    });

    if (!ok) return false;

    try {
      await deleteUser(u.id);
      await refreshUsers();

      await showAlert({
        title: translation("Users.alerts.userDeleted.title"),
        message: translation("Users.alerts.userDeleted.message", {
          name: u.name,
        }),
        tone: "success",
      });

      return true;
    } catch (err) {
      console.warn("[Users] delete user error:", err);

      await showAlert({
        title: translation("Users.alerts.deleteUserFailed.title"),
        message: translation("Users.alerts.deleteUserFailed.message"),
        tone: "danger",
      });

      return false;
    }
  }

  async function changeAssistant(u, newAssistantId) {
    try {
      const result = await updateUser(rowAssistantPatch(u, newAssistantId));

      if (!result.ok) {
        throw new Error(result.errorText || "Failed to update assistant.");
      }

      await refreshUsers();

      await showAlert({
        title: translation("Users.alerts.assistantUpdated.title"),
        message: translation("Users.alerts.assistantUpdated.message", {
          name: u.name,
        }),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Users] update assistant error:", err);

      await showAlert({
        title: translation("Users.alerts.assistantUpdateFailed.title"),
        message: translation("Users.alerts.assistantUpdateFailed.message"),
        tone: "danger",
      });
    }
  }

  return { createUser: createOne, deleteUser: deleteOne, changeAssistant };
}
