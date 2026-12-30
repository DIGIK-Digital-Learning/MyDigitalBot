import styles from "../broadcast.module.css";

/**
 * Painel de composição. Recebe o telemóvel já montado e junta-lhe a sequência
 * e os links rastreados. Enviar ou agendar escolhe-se no passo «Rever».
 */
export default function MessageComposer({
  title,
  onBack,
  hint,
  warning = null,
  chainControls = null,
  activeToolPanel,
  translation,
  phone,
  children,
}) {
  return (
    <div className={styles.panel}>
      <div className={styles.composerHead}>
        <div className={styles.panelTitle} style={{ marginBottom: 0 }}>
          {title}
        </div>

        {onBack && (
          <button type="button" className={styles.backBtn} onClick={onBack}>
            {translation("Broadcast.composer.back")}
          </button>
        )}
      </div>

      {chainControls}

      {hint ? <div className={styles.composerHint}>{hint}</div> : null}

      {/*
        Os links fazem parte da mensagem: o botão 🔗 está na barra do telemóvel
        e o painel abre logo por baixo dele (#235).
      */}
      <div>
        <div>{phone}</div>

        {activeToolPanel === "links" && children ? (
          <div className={styles.inlineToolPanel} data-testid="links-panel">
            {children}
          </div>
        ) : null}

        {/* Porque não se pode avançar, quando não é óbvio. */}
        {warning ? (
          <div className={styles.composerWarning} role="status">
            {warning}
          </div>
        ) : null}
      </div>
    </div>
  );
}
