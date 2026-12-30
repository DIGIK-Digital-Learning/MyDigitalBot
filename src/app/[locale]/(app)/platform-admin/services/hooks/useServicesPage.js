"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import { addMonths, currentMonth, isFreeMonth } from "@/lib/platform/serviceCosts";

import {
  clearCost,
  createService,
  deleteService,
  saveCost,
  updateService,
} from "../lib/services.api";
import {
  MONTHS_BACK,
  costBody,
  costDraft,
  formatMonth,
  sameDraft,
  serviceBody,
  serviceDraft,
  splitServices,
} from "../lib/services.helpers";
import { buildSummary } from "../lib/summary.helpers";
import useServicesData from "./useServicesData";

/**
 * Estado da página «Serviços e custos» (#362, #363): o mês, o resumo, a lista
 * e o formulário aberto. Só há um formulário de cada vez:
 * { type: "cost" | "service", serviceId (null = novo), draft, initial, error }.
 */
export default function useServicesPage() {
  const t = useTranslations("Admin.services");
  const locale = useLocale();
  const confirm = useConfirm();

  const [latestMonth] = useState(() => currentMonth());
  const [month, setMonth] = useState(latestMonth);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const firstMonth = addMonths(latestMonth, 1 - MONTHS_BACK);
  const data = useServicesData({ firstMonth, latestMonth });
  const { services, costsByMonth } = data;
  const costs = useMemo(() => costsByMonth[month] ?? {}, [costsByMonth, month]);

  const lists = useMemo(() => splitServices(services, costs, month), [services, costs, month]);
  const summary = useMemo(
    () => buildSummary({ services, costsByMonth, month, latestMonth, firstMonth }),
    [services, costsByMonth, month, latestMonth, firstMonth],
  );

  /* Com texto por guardar, pergunta antes de o perder. */
  async function canLeaveForm() {
    if (!form || sameDraft(form.draft, form.initial)) return true;
    return confirm({
      title: t("discardTitle"),
      message: t("discardMessage"),
      confirmText: t("discard"),
      cancelText: t("keepEditing"),
    });
  }

  async function changeMonth(next) {
    if (next === month || busy || !(await canLeaveForm())) return;
    setForm(null);
    setMonth(next);
  }

  /* Abre um formulário; carregar outra vez no mesmo botão fecha-o. */
  async function toggleForm(type, service = null) {
    if (busy || !(await canLeaveForm())) return;
    const serviceId = service?.id ?? null;
    if (form?.type === type && form.serviceId === serviceId) {
      setForm(null);
      return;
    }
    const draft = type === "cost" ? costDraft(costs[serviceId], locale) : serviceDraft(service, month);
    setForm({ type, serviceId, draft, initial: draft, error: null });
  }

  function setField(field, value) {
    setForm((prev) => ({ ...prev, error: null, draft: { ...prev.draft, [field]: value } }));
  }

  /* Uma ação de cada vez. Se falhar, o formulário fica aberto com o motivo. */
  async function run(action) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      setForm(null);
    } catch (error) {
      const known = error?.code ? `errors.${error.code}` : null;
      const message = known && t.has(known) ? t(known) : t("errors.default");
      setForm((prev) => (prev ? { ...prev, error: message } : prev));
    } finally {
      setBusy(false);
    }
  }

  const submitCost = () =>
    run(async () => {
      const { item } = await saveCost(form.serviceId, month, costBody(form.draft));
      data.putCost(form.serviceId, month, item);
    });

  async function removeCost(service) {
    const confirmed = await confirm({
      title: t("clearTitle"),
      message: t(isFreeMonth(service, month) ? "clearMessageFree" : "clearMessage", {
        service: service.name,
        month: formatMonth(month, locale),
      }),
      confirmText: t("clear"),
      cancelText: t("cancel"),
      tone: "danger",
    });
    if (!confirmed) return;
    await run(async () => {
      await clearCost(service.id, month);
      data.putCost(service.id, month, null);
    });
  }

  const submitService = () =>
    run(async () => {
      const body = serviceBody(form.draft);
      const { item } = form.serviceId
        ? await updateService(form.serviceId, body)
        : await createService(body);
      data.putService(item);
    });

  async function setServiceActive(service, isActive) {
    if (!(await canLeaveForm())) return;
    await run(async () => {
      data.putService((await updateService(service.id, { isActive })).item);
    });
  }

  async function removeService(service) {
    const confirmed = await confirm({
      title: t("deleteTitle", { service: service.name }),
      message: t("deleteMessage"),
      confirmText: t("delete"),
      cancelText: t("cancel"),
      tone: "danger",
    });
    if (!confirmed) return;
    await run(async () => {
      await deleteService(service.id);
      data.dropService(service.id);
    });
  }

  return {
    t,
    locale,
    status: data.status,
    load: data.load,
    month,
    latestMonth,
    changeMonth,
    costs,
    costsStatus: data.costsStatus,
    retryCosts: data.retryCosts,
    ...lists,
    summary,
    form,
    busy,
    toggleForm,
    setField,
    submitCost,
    removeCost,
    submitService,
    setServiceActive,
    removeService,
  };
}
