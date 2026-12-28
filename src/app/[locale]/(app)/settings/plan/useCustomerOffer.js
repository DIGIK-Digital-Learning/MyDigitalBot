"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import { acceptOffer, fetchOffer } from "@/lib/billing/billing.api";

/* A proposta à medida desta organização (#333) e «Aceitar proposta». */
export default function useCustomerOffer(orgId) {
  const t = useTranslations("Billing.offer");
  const showAlert = useAlert();
  const confirm = useConfirm();
  const [offer, setOffer] = useState(null);
  const [busy, setBusy] = useState(false);

  /* Se falhar, a página dos planos continua a servir: só não há proposta. */
  const load = useCallback(async () => {
    if (!orgId) return;
    setOffer(await fetchOffer(orgId).catch(() => null));
  }, [orgId]);

  useEffect(() => {
    load();
  }, [load]);

  async function accept() {
    const confirmed = await confirm({
      title: t("confirmTitle"),
      message: t("confirmMessage"),
      confirmText: t("accept"),
      cancelText: t("back"),
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      await acceptOffer(orgId, offer.id);
    } catch (error) {
      await showAlert({
        title: t("errorTitle"),
        message: t(error.code === "OFFER_NOT_AVAILABLE" ? "notAvailable" : "error"),
        tone: "danger",
      });
    }
    await load();
    setBusy(false);
  }

  return { offer, busy, accept };
}
