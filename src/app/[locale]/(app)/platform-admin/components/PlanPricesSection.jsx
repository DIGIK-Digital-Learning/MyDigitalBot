"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";
import { netFromGross } from "@/lib/billing/vat";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import {
  cancelPlanPrice,
  fetchPlanPrices,
  savePlanPrice,
} from "@/lib/admin/admin.api";

import styles from "../admin.module.css";

/*
 * Administração → Preços dos planos (L1, decidido a 18/12). O preço novo
 * entra já, ou numa data escolhida (agendado). Ao gravar, o site atualiza as
 * páginas com preços. Quem já é cliente mantém o preço que pagou.
 */
export default function PlanPricesSection() {
  const t = useTranslations("Admin.prices");
  const translation = useTranslations();
  const locale = useLocale();
  const showAlert = useAlert();
  const confirm = useConfirm();

  const [items, setItems] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchPlanPrices();
      setItems(data.items);
    } catch (error) {
      setItems([]);
      await showAlert({ title: translation("Common.error"), message: error.message, tone: "danger" });
    }
  }, [showAlert, translation]);

  useEffect(() => {
    load();
  }, [load]);

  const money = (cents) =>
    new Intl.NumberFormat(locale === "en" ? "en-GB" : "pt-PT", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
      useGrouping: "always",
    }).format(cents / 100);

  const day = (iso) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "pt-PT", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Lisbon",
    }).format(new Date(iso));

  function setDraft(planId, field, value) {
    setDrafts((prev) => ({ ...prev, [planId]: { ...prev[planId], [field]: value } }));
  }

  async function save(item) {
    const draft = drafts[item.planId] ?? {};
    if (!draft.amount) return;

    /* A data escolhida conta a partir das 00:00 de Lisboa (~ 00:00 UTC no inverno). */
    const validFrom = draft.from ? new Date(`${draft.from}T00:00:00`).toISOString() : null;
    const confirmed = await confirm({
      title: t("confirmTitle", { plan: item.name }),
      message: validFrom
        ? t("confirmScheduled", { amount: draft.amount, date: day(validFrom) })
        : t("confirmNow", { amount: draft.amount }),
      confirmText: t("save"),
      cancelText: translation("Admin.cancel"),
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      await savePlanPrice({ planId: item.planId, amount: draft.amount, validFrom, note: draft.note });
      setDrafts((prev) => ({ ...prev, [item.planId]: {} }));
      await load();
    } catch (error) {
      const key = error.code ? `errors.${error.code}` : null;
      await showAlert({
        title: translation("Common.error"),
        message: key && t.has(key) ? t(key) : error.message,
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(price, item) {
    const confirmed = await confirm({
      title: t("cancelTitle", { plan: item.name }),
      message: t("cancelMessage", { amount: money(price.amountCents), date: day(price.validFrom) }),
      confirmText: t("cancelConfirm"),
      cancelText: t("keepScheduled"),
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await cancelPlanPrice(price.id);
      await load();
    } catch (error) {
      await showAlert({ title: translation("Common.error"), message: error.message, tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.section} aria-labelledby="plan-prices-title">
      <div className={styles.sectionHeading}>
        <h2 id="plan-prices-title">{t("title")}</h2>
        <p>{t("description")}</p>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t("plan")}</th>
              <th>{t("current")}</th>
              <th>{t("scheduled")}</th>
              <th>{t("newPrice")}</th>
              <th>{t("from")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((item) =>
              item.quoteOnly ? (
                <tr key={item.planId}>
                  <th scope="row">
                    {item.name}
                    <span className={styles.muted}>{item.slug}</span>
                  </th>
                  <td colSpan={5}>
                    {t("quoteOnly")}
                    <span className={styles.muted}>{t("quoteOnlyHint")}</span>
                  </td>
                </tr>
              ) : (
                <tr key={item.planId}>
                  <th scope="row">
                    {item.name}
                    <span className={styles.muted}>{item.slug}</span>
                  </th>
                  <td>
                    {item.current ? (
                      <>
                        {money(item.current.amountCents)}
                        <span className={styles.muted}>
                          {t("net", { price: money(netFromGross(item.current.amountCents)) })}
                        </span>
                        <span className={styles.muted}>
                          {t("since", { date: day(item.current.validFrom) })}
                        </span>
                      </>
                    ) : (
                      <span className={styles.muted}>{t("none")}</span>
                    )}
                  </td>
                  <td>
                    {item.scheduled.length === 0 ? (
                      <span className={styles.muted}>—</span>
                    ) : (
                      item.scheduled.map((price) => (
                        <div key={price.id}>
                          {money(price.amountCents)}{" "}
                          <span className={styles.muted}>{t("on", { date: day(price.validFrom) })}</span>{" "}
                          <button
                            type="button"
                            className={styles.linkButton}
                            disabled={busy}
                            onClick={() => cancel(price, item)}
                          >
                            {t("cancelScheduled")}
                          </button>
                        </div>
                      ))
                    )}
                  </td>
                  <td>
                    <input
                      className={styles.input}
                      inputMode="decimal"
                      placeholder="0,00"
                      value={drafts[item.planId]?.amount ?? ""}
                      aria-label={`${item.name}: ${t("newPrice")}`}
                      onChange={(event) => setDraft(item.planId, "amount", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className={styles.input}
                      type="date"
                      value={drafts[item.planId]?.from ?? ""}
                      aria-label={`${item.name}: ${t("from")}`}
                      onChange={(event) => setDraft(item.planId, "from", event.target.value)}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.button}
                      disabled={busy || !drafts[item.planId]?.amount}
                      onClick={() => save(item)}
                    >
                      {t("save")}
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      <p className={styles.muted}>{t("hint")}</p>
    </section>
  );
}
