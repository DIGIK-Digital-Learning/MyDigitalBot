"use client";

import { useState } from "react";
import { Info } from "lucide-react";

import styles from "../media.module.css";

/**
 * Ícone com explicação ao passar o rato ou ao focar. A explicação é fixa no
 * ecrã, para não ser cortada pela tabela, que tem scroll próprio.
 */
export default function InfoHint({ text }) {
  const [pos, setPos] = useState(null);

  function show(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    setPos({ top: rect.top + rect.height / 2, right: window.innerWidth - rect.left + 8 });
  }

  return (
    <span
      className={styles.infoHint}
      tabIndex={0}
      role="img"
      aria-label={text}
      onMouseEnter={show}
      onFocus={show}
      onMouseLeave={() => setPos(null)}
      onBlur={() => setPos(null)}
    >
      <Info size={15} aria-hidden />
      {pos ? (
        <span
          className={styles.infoTooltip}
          style={{ top: pos.top, right: pos.right }}
          aria-hidden
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}
