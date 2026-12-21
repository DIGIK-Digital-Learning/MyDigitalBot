import { ChevronRight } from "lucide-react";

import { Link } from "@/i18n/navigation";

import styles from "../analytics.module.css";

/**
 * Painel de secção com cabeçalho, descrição, link e botão para ocultar.
 */
export default function Section({
  title,
  description,
  linkHref,
  linkLabel,
  visible = true,
  onToggle,
  toggleLabels,
  children,
}) {
  return (
    <section data-pdf-section={visible ? "" : undefined} data-html2canvas-ignore={visible ? undefined : "true"} className={`${styles.section} ${!visible ? styles.sectionCollapsed : ""}`}>
      <header className={styles.sectionHeader}>
        <div className={styles.sectionCopy}>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        <div className={styles.sectionActions} data-html2canvas-ignore="true">
          {linkHref && visible ? (
            <Link href={linkHref} className={styles.sectionLink}>
              {linkLabel}
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
          ) : null}
          {onToggle ? (
            <button type="button" className={styles.sectionToggle} onClick={onToggle}>
              {visible ? toggleLabels.hide : toggleLabels.show}
            </button>
          ) : null}
        </div>
      </header>
      {visible ? children : null}
    </section>
  );
}
