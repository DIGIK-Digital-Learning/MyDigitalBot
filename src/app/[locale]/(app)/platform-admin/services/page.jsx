"use client";

import { ArrowLeft, Plus } from "lucide-react";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import { Link } from "@/i18n/navigation";

import adminStyles from "../admin.module.css";
import AdminSkeleton from "../components/AdminSkeleton";
import CostChart from "./components/CostChart";
import InactiveServices from "./components/InactiveServices";
import MonthPicker from "./components/MonthPicker";
import MonthSummary from "./components/MonthSummary";
import ServiceForm from "./components/ServiceForm";
import ServiceRow from "./components/ServiceRow";
import useServicesPage from "./hooks/useServicesPage";
import { formatMonth } from "./lib/services.helpers";
import styles from "./services.module.css";

/**
 * Administração → Serviços e custos (#362, #363), só para a equipa DIGIK:
 * o que custou cada serviço em cada mês, o total e a evolução. Os valores entram à mão, em euros sem IVA.
 */
export default function ServicesPage() {
  const page = useServicesPage();
  const { t, status, form, costsStatus } = page;

  if (status === "loading") return <AdminSkeleton label={t("loading")} />;

  if (status !== "ready") {
    return (
      <div className={adminStyles.page}>
        <PageHeader title={t("title")} subtitle={t(status)} />
        {status === "failed" ? (
          <button type="button" className={adminStyles.button} onClick={page.load}>
            {t("retry")}
          </button>
        ) : null}
      </div>
    );
  }

  const adding = form?.type === "service" && form.serviceId === null;

  return (
    <div className={adminStyles.page}>
      <div className={styles.top}>
        <Link href="/platform-admin" className={styles.back}>
          <ArrowLeft aria-hidden size={16} />
          {t("back")}
        </Link>
        <PageHeader title={t("title")} subtitle={t("subtitle")}>
          <button
            type="button"
            className={styles.primary}
            aria-expanded={adding}
            onClick={() => page.toggleForm("service")}
          >
            <Plus aria-hidden size={16} />
            {t("add")}
          </button>
        </PageHeader>
      </div>

      {adding ? (
        <section className={adminStyles.section} aria-label={t("add")}>
          <ServiceForm page={page} />
        </section>
      ) : null}

      <section className={adminStyles.section} aria-label={t("summary.title")}>
        <div className={styles.toolbar}>
          <MonthPicker page={page} />
          {costsStatus === "ready" ? (
            <p className={page.missing ? styles.missing : styles.complete} role="status">
              {page.missing ? t("missing", { count: page.missing }) : t("complete")}
            </p>
          ) : null}
        </div>

        {costsStatus === "failed" ? (
          <p className={styles.notice} role="alert">
            {t("costsFailed")}{" "}
            <button type="button" className={adminStyles.linkButton} onClick={page.retryCosts}>
              {t("retry")}
            </button>
          </p>
        ) : null}

        {costsStatus === "ready" ? (
          <div className={styles.overview}>
            <MonthSummary page={page} />
            <CostChart page={page} />
          </div>
        ) : null}
      </section>

      <section className={adminStyles.section} aria-labelledby="month-values">
        <h2 id="month-values" className={styles.listTitle}>
          {t("monthValues", { month: formatMonth(page.month, page.locale) })}
        </h2>
        {page.shown.length ? (
          <ul className={styles.list}>
            {page.shown.map((service) => (
              <ServiceRow key={service.id} page={page} service={service} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>{t("empty")}</p>
        )}
      </section>

      <InactiveServices page={page} />
    </div>
  );
}
