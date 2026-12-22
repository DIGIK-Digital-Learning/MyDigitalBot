"use client";

import { useTranslations } from "next-intl";

import styles from "../analytics.module.css";
import LinksTable from "./LinksTable";

/* Todos os links seguidos, por número de cliques. */
export default function LinksModal({ links, format, onClose }) {
  const t = useTranslations("Analytics");

  return (
    <div className={styles.modalBackdrop} onClick={onClose}>
      <section
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-label={t("rankings.allLinksTitle")}
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.sectionHeader}>
          <div className={styles.sectionCopy}>
            <h2>{t("rankings.allLinksTitle")}</h2>
            <p>{t("rankings.allLinksDescription")}</p>
          </div>
          <button type="button" className={styles.sectionToggle} onClick={onClose}>
            {t("rankings.close")}
          </button>
        </header>
        <div className={styles.modalBody}>
          <LinksTable rows={links} format={format} />
        </div>
      </section>
    </div>
  );
}
