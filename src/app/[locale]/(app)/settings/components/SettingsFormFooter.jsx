import styles from "../settings.module.css";

/* Mensagem do último gravar e o botão «Guardar». */
export default function SettingsFormFooter({ t, feedback, saving }) {
  return (
    <div className={styles.formFooter}>
      {feedback && (
        <p
          className={
            feedback.tone === "success"
              ? styles.successMessage
              : styles.errorMessage
          }
          role="status"
        >
          {feedback.message}
        </p>
      )}
      <button className={styles.primaryButton} disabled={saving}>
        {saving ? t("saving") : t("save")}
      </button>
    </div>
  );
}
