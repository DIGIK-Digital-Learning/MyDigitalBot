"use client";

import AdminSkeleton from "./components/AdminSkeleton";
import OrganizationsSection from "./components/OrganizationsSection";
import PlanLimitsSection from "./components/PlanLimitsSection";
import PlanPricesSection from "./components/PlanPricesSection";
import ServicesLink from "./components/ServicesLink";
import TryPlanSection from "./components/TryPlanSection";
import usePlatformAdmin from "./hooks/usePlatformAdmin";
import styles from "./admin.module.css";

/**
 * Área de administração dos planos (#208), só para a equipa DIGIK: mudar o
 * plano de cada organização e ver o que já gastou, editar os limites dos
 * planos e experimentar a app como outro plano na própria organização.
 */
export default function AdminPage() {
  const admin = usePlatformAdmin();
  const { translation, status, data, busy } = admin;

  if (status === "loading") {
    return <AdminSkeleton label={translation("Admin.loading")} />;
  }

  if (status === "forbidden") {
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>{translation("Admin.title")}</h1>
        <p className={styles.pageDescription}>{translation("Admin.forbidden")}</p>
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className={styles.page}>
        <p className={styles.pageDescription}>{translation("Admin.failed")}</p>
        <button type="button" className={styles.button} onClick={admin.load}>
          {translation("Admin.retry")}
        </button>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <ServicesLink translation={translation} />

      {admin.ownOrg ? (
        <TryPlanSection
          translation={translation}
          ownOrg={admin.ownOrg}
          plans={data.plans}
          busy={busy}
          onSwitch={admin.switchPlan}
        />
      ) : null}

      <OrganizationsSection translation={translation} admin={admin} />

      <PlanLimitsSection
        translation={translation}
        plans={data.plans}
        drafts={admin.plans.drafts}
        busy={busy}
        onDraft={admin.plans.setDraft}
        onSave={admin.plans.savePlan}
      />

      <PlanPricesSection />
    </div>
  );
}
