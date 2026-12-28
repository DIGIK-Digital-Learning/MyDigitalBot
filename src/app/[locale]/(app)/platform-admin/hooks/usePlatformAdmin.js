"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import {
  announceAdminPlanChanged,
  changeOrganizationPlan,
  connectOrganizationTeams,
  connectOrganizationWhatsapp,
  updatePlanLimits,
} from "@/lib/admin/admin.api";
import { TEAMS_TENANT_MISSING } from "@/lib/whatsapp/channel";

import { filterOrganizations, hasOwnLimits, planLimitsBody } from "../lib/platformAdmin.helpers";
import useAdminOverview from "./useAdminOverview";
import useDemoDeadlines from "./useDemoDeadlines";
import useOrganizationLimits from "./useOrganizationLimits";
import useOrganizationOffer from "./useOrganizationOffer";

/**
 * Estado da administração da plataforma: dados, pesquisa, mudar de plano,
 * prazo da Demo, ligar canais, limites próprios, propostas e limites dos
 * planos. Uma ação de cada vez (`busy`); depois de cada uma volta a pedir os
 * dados.
 */
export default function usePlatformAdmin() {
  const translation = useTranslations();
  const showAlert = useAlert();
  const confirm = useConfirm();
  const overview = useAdminOverview();
  const { data, load } = overview;

  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  /* Formulário «Ligar WhatsApp» aberto: { orgId, channelId, wabaId }. */
  const [whatsappDraft, setWhatsappDraft] = useState(null);

  const organizations = useMemo(
    () => filterOrganizations(data?.organizations, query),
    [data, query],
  );

  async function showError(error) {
    await showAlert({
      title: translation("Common.error"),
      message: error.message,
      tone: "danger",
    });
  }

  /* Liga o `busy` durante a ação; um erro aparece num aviso. */
  async function run(action, onError = showError) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      await onError(error);
    } finally {
      setBusy(false);
    }
  }

  /* Na própria organização avisa a app (contadores, faixa da Demo). */
  async function afterChange(org) {
    if (org.id === data.adminOrgId) announceAdminPlanChanged();
    await load();
  }

  const deadlines = useDemoDeadlines({ translation, confirm, run, afterChange });
  const ownLimits = useOrganizationLimits({ translation, confirm, run, afterChange });
  const offers = useOrganizationOffer({
    translation,
    confirm,
    run,
    afterChange,
    showAlert,
    emails: Boolean(data?.offerEmails),
  });

  async function connectTeams(org) {
    const confirmed = await confirm({
      title: translation("Admin.organizations.teamsConfirmTitle"),
      message: translation("Admin.organizations.teamsConfirmMessage", {
        org: org.name,
      }),
      confirmText: translation("Admin.organizations.teamsConfirm"),
      cancelText: translation("Admin.cancel"),
    });
    if (!confirmed) return;

    await run(
      async () => {
        await connectOrganizationTeams(org.id);
        await load();
      },
      (error) =>
        error?.code === TEAMS_TENANT_MISSING
          ? showError({
              message: translation("Admin.organizations.teamsTenantHint"),
            })
          : showError(error),
    );
  }

  async function connectWhatsapp(org) {
    await run(
      async () => {
        await connectOrganizationWhatsapp(org.id, {
          channelId: whatsappDraft?.channelId ?? "",
          wabaId: whatsappDraft?.wabaId ?? "",
        });
        setWhatsappDraft(null);
        await load();
      },
      async (error) => {
        const known = error?.code
          ? `Admin.organizations.whatsappErrors.${error.code}`
          : null;
        await showAlert({
          title: translation("Common.error"),
          message:
            known && translation.has(known) ? translation(known) : error.message,
          tone: "danger",
        });
      },
    );
  }

  async function switchPlan(org, planId) {
    const plan = data.plans.find((item) => item.id === Number(planId));
    if (!plan || plan.id === org.plan?.id) return;

    const own = org.id === data.adminOrgId;
    const confirmed = await confirm({
      title: translation("Admin.organizations.confirmTitle"),
      message: [
        translation(
          own
            ? "Admin.organizations.confirmOwn"
            : "Admin.organizations.confirmMessage",
          { org: org.name, plan: plan.name },
        ),
        /* Os limites próprios não saem com a troca de plano (#331). */
        hasOwnLimits(org) ? translation("Admin.ownLimits.keptOnPlanChange") : null,
      ]
        .filter(Boolean)
        .join(" "),
      confirmText: translation("Admin.organizations.confirm"),
      cancelText: translation("Admin.cancel"),
    });
    if (!confirmed) return;

    await run(async () => {
      await changeOrganizationPlan(org.id, plan.id);
      await afterChange(org);
    });
  }

  async function savePlan(plan) {
    const draft = overview.drafts[plan.id];
    const confirmed = await confirm({
      title: translation("Admin.plans.confirmTitle", { plan: plan.name }),
      message: translation("Admin.plans.confirmMessage", {
        count: plan.orgCount,
      }),
      confirmText: translation("Admin.plans.save"),
      cancelText: translation("Admin.cancel"),
    });
    if (!confirmed) return;

    await run(async () => {
      await updatePlanLimits(plan.id, planLimitsBody(draft));
      await load();
    });
  }

  return {
    translation,
    status: overview.status,
    data,
    load,
    busy,
    query,
    setQuery,
    organizations,
    ownOrg: data?.organizations.find((org) => org.id === data.adminOrgId),
    switchPlan,
    deadlines,
    ownLimits,
    offers,
    channels: {
      whatsappDraft,
      setWhatsappDraft,
      connectWhatsapp,
      connectTeams,
    },
    plans: {
      drafts: overview.drafts,
      setDraft: overview.setDraft,
      savePlan,
    },
  };
}
