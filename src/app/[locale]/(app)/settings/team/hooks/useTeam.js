"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import useOrganization from "@/app/hooks/useOrganization";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  changeTeamMemberType,
  fetchTeam,
  inviteTeamMember,
  removeTeamMember,
  resendTeamInvite,
} from "@/lib/organizations/organizations.api";

import {
  assignableTypes as assignableTypesOf,
  defaultInviteTypeId,
  inviteLimits,
  memberType,
} from "../lib/team.helpers";

/**
 * Estado da Equipa (#247): a lista, o convite e as ações de cada pessoa.
 * Depois de cada ação volta a pedir a lista; os erros aparecem num aviso.
 */
export default function useTeam() {
  const t = useTranslations("Team");
  const locale = useLocale();
  const { user } = useAuth();
  const { org } = useOrganization(user);
  const orgId = org?.id ?? null;
  const confirm = useConfirm();
  const showAlert = useAlert();
  const { can, lock } = usePermissions();
  const canManage = can(PERMISSIONS.TEAM_MANAGE);

  const [team, setTeam] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [email, setEmail] = useState("");
  const [typeId, setTypeId] = useState(null);
  const [inviting, setInviting] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    try {
      setTeam(await fetchTeam(orgId));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [orgId]);

  useEffect(() => {
    load();
  }, [load]);

  /*
   * Os tipos que quem está na página pode dar (#247, 4/4): os predefinidos
   * traduzidos e os personalizados com o nome que a organização lhes deu.
   */
  const assignableTypes = assignableTypesOf(team);
  const typeLabel = (type) =>
    type?.isSystem && t.has(`types.${type.key}`) ? t(`types.${type.key}`) : type?.name ?? "—";
  const memberTypeLabel = (member) => typeLabel(memberType(team, member));

  /* Por omissão, o Editor (ou o primeiro que se pode dar). */
  useEffect(() => {
    if (!team || assignableTypes.some((type) => type.id === typeId)) return;
    setTypeId(defaultInviteTypeId(assignableTypes));
  }, [team, typeId, assignableTypes]);

  const errorText = (error) =>
    t.has(`errors.${error?.code}`) ? t(`errors.${error.code}`) : t("errors.generic");

  const { teamFull, seatsFull, fullKey } = inviteLimits(team);

  /* Uma ação numa pessoa: liga o `busyId`, volta a carregar e mostra o erro. */
  async function runOnMember(member, action) {
    setBusyId(member.id);
    try {
      await action();
      await load();
    } catch (error) {
      void showAlert({ title: t("errors.title"), message: errorText(error), tone: "danger" });
    } finally {
      setBusyId(null);
    }
  }

  async function invite(event) {
    event.preventDefault();
    if (!email.trim() || !typeId) return;
    setInviting(true);
    try {
      const result = await inviteTeamMember(orgId, { email, typeId, locale });
      setEmail("");
      void showAlert({
        title: t("invite.sentTitle"),
        message: result.emailSent
          ? t("invite.sent", { email: result.email })
          : t("invite.added", { email: result.email }),
        tone: "success",
      });
      await load();
    } catch (error) {
      void showAlert({ title: t("invite.errorTitle"), message: errorText(error), tone: "danger" });
    } finally {
      setInviting(false);
    }
  }

  function changeType(member, nextType) {
    return runOnMember(member, () => changeTeamMemberType(orgId, member.id, nextType));
  }

  /* O link do convite expira; quem ainda não entrou recebe um novo. */
  function resend(member) {
    return runOnMember(member, async () => {
      const result = await resendTeamInvite(orgId, member.id, locale);
      void showAlert({
        title: t("resend.sentTitle"),
        message: t("resend.sent", { email: result.email }),
        tone: "success",
      });
    });
  }

  async function remove(member) {
    const ok = await confirm({
      title: t("remove.title", { email: member.email ?? "" }),
      message: t("remove.message"),
      confirmText: t("remove.confirm"),
      cancelText: t("remove.cancel"),
      tone: "danger",
    });
    if (!ok) return;
    await runOnMember(member, () => removeTeamMember(orgId, member.id));
  }

  const formatDate = (value) =>
    value
      ? new Date(value).toLocaleDateString(locale, {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";

  return {
    t,
    team,
    loadError,
    load,
    canManage,
    lock,
    assignableTypes,
    typeLabel,
    memberTypeLabel,
    formatDate,
    busyId,
    invite: {
      email,
      setEmail,
      typeId,
      setTypeId,
      inviting,
      submit: invite,
      blocked: teamFull || seatsFull,
      fullHint: fullKey ? t(fullKey) : undefined,
    },
    changeType,
    resend,
    remove,
  };
}
