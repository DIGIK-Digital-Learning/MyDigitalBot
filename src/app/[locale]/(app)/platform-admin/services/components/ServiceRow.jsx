import { ExternalLink } from "lucide-react";

import { isFreeMonth } from "@/lib/platform/serviceCosts";

import { formatDateTime, formatMoney, formatMonth } from "../lib/services.helpers";
import styles from "../services.module.css";
import CostForm from "./CostForm";
import ServiceForm from "./ServiceForm";

/* O valor do mês. Sem resposta do servidor não se diz «Por registar». */
function CostValue({ page, service, cost, free }) {
  const { t, locale, costsStatus } = page;
  if (costsStatus !== "ready") return <span className={styles.pending}>—</span>;
  if (!cost && free) {
    return (
      <>
        <span className={styles.amount}>
          <strong>{formatMoney(0, locale)}</strong>
          <span className={styles.free}>{t("free")}</span>
        </span>
        <small>{t("freeSince", { month: formatMonth(service.freeFrom, locale) })}</small>
      </>
    );
  }
  if (!cost) return <span className={styles.pending}>{t("notRecorded")}</span>;

  return (
    <>
      <span className={styles.amount}>
        <strong>{formatMoney(cost.amountCents, locale)}</strong>
        <span className={cost.source === "invoice" ? styles.invoice : styles.estimate}>
          {t(`sources.${cost.source}`)}
        </span>
      </span>
      {cost.originalAmountCents !== null ? (
        <small>
          {t("originalValue", {
            amount: formatMoney(cost.originalAmountCents, locale, cost.originalCurrency),
          })}
        </small>
      ) : null}
      {cost.note ? <small>{cost.note}</small> : null}
      <small>
        {t("updated", {
          date: formatDateTime(cost.updatedAt, locale),
          user: cost.updatedBy ?? t("unknownUser"),
        })}
      </small>
    </>
  );
}

/* Um serviço: o que é, o valor do mês e, por baixo, o formulário aberto. */
export default function ServiceRow({ page, service }) {
  const { t, costs, costsStatus, form, busy, toggleForm } = page;
  const cost = costs[service.id];
  const free = isFreeMonth(service, page.month);
  const openForm = form?.serviceId === service.id ? form.type : null;

  return (
    <li className={styles.item}>
      <div className={styles.row}>
        <div className={styles.identity}>
          <span className={styles.name}>
            <strong>{service.name}</strong>
            {service.planName ? <span className={styles.tag}>{service.planName}</span> : null}
            {service.isActive ? null : <span className={styles.tag}>{t("inactive")}</span>}
          </span>
          {service.purpose ? <small>{service.purpose}</small> : null}
          {service.ownerName ? <small>{t("owner", { name: service.ownerName })}</small> : null}
          {service.panelUrl ? (
            <a href={service.panelUrl} target="_blank" rel="noopener noreferrer">
              {t("openPanel")}
              <ExternalLink aria-hidden size={13} />
              <span className={styles.srOnly}>{t("panelOf", { service: service.name })}</span>
            </a>
          ) : null}
        </div>

        <div className={styles.value}>
          <CostValue page={page} service={service} cost={cost} free={free} />
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={cost || free ? styles.secondary : styles.primary}
            aria-expanded={openForm === "cost"}
            aria-label={t(cost ? "correctFor" : "recordFor", { service: service.name })}
            disabled={busy || costsStatus !== "ready"}
            onClick={() => toggleForm("cost", service)}
          >
            {t(cost ? "correct" : "record")}
          </button>
          <button
            type="button"
            className={styles.secondary}
            aria-expanded={openForm === "service"}
            aria-label={t("editFor", { service: service.name })}
            disabled={busy}
            onClick={() => toggleForm("service", service)}
          >
            {t("edit")}
          </button>
        </div>
      </div>

      {openForm === "cost" ? <CostForm page={page} service={service} cost={cost} /> : null}
      {openForm === "service" ? <ServiceForm page={page} service={service} /> : null}
    </li>
  );
}
