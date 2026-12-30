import adminStyles from "../../admin.module.css";
import styles from "../services.module.css";
import ServiceRow from "./ServiceRow";

/*
 * Os serviços inativos sem valor no mês escolhido: não contam como em falta,
 * mas continuam à mão para os reativar ou registar uma última fatura.
 */
export default function InactiveServices({ page }) {
  const { t, inactive, costsStatus } = page;
  /* Até se saberem os custos do mês, não se sabe quais ficam aqui. */
  if (!inactive.length || costsStatus === "loading") return null;

  return (
    <details className={`${adminStyles.section} ${styles.inactiveSection}`}>
      <summary>{t("inactiveCount", { count: inactive.length })}</summary>
      <ul className={styles.list}>
        {inactive.map((service) => (
          <ServiceRow key={service.id} page={page} service={service} />
        ))}
      </ul>
    </details>
  );
}
