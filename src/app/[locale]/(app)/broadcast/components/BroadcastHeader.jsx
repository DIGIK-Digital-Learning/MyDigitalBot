import { ArrowRight } from "lucide-react";

import styles from "../broadcast.module.css";

/*
 * Barra por cima da mensagem: à esquerda, o que se escolhe nesse passo; à
 * direita, os envios de hoje e o passo seguinte.
 *
 * `next`: { label, onClick, disabled }.
 */
export default function BroadcastHeader({ next, info, children }) {
  return (
    <div className={styles.headerRow}>
      {children}

      <div className={styles.actionsRight}>
        {info}

        {next ? (
          <button
            type="button"
            className={`${styles.primaryBtn} ${styles.primaryBtnWithIcon}`}
            onClick={next.onClick}
            data-testid="next-step"
            disabled={next.disabled}
          >
            {next.label}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
