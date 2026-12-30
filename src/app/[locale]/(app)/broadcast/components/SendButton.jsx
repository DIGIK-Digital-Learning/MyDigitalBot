import { Loader2 } from "lucide-react";

import usePermissions from "@/app/PermissionsContext";
import { sendPermissionFor } from "@/lib/auth/permissions";

import styles from "../broadcast.module.css";

/* «Enviar» ou «Agendar para …»; pede a permissão do canal escolhido (#247). */
export default function SendButton({
  channel,
  sending,
  canSend,
  deliveryMode,
  scheduleActionLabel,
  onClick,
  translation,
}) {
  const { can, lock } = usePermissions();
  const sendPermission = sendPermissionFor(channel);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={sending || !canSend || !can(sendPermission)}
      aria-busy={sending}
      {...lock(sendPermission)}
      className={`${styles.primaryBtn} ${styles.primaryBtnWithIcon}`}
    >
      {/* A enviar: rodinha no botão até se fechar o resultado. */}
      {sending ? (
        <>
          <Loader2
            size={16}
            className={styles.sendingSpinner}
            aria-hidden="true"
            data-testid="sending-spinner"
          />
          {translation("Broadcast.sending")}
        </>
      ) : deliveryMode === "schedule" ? (
        scheduleActionLabel || translation("Broadcast.schedule")
      ) : (
        translation("Broadcast.send")
      )}
    </button>
  );
}
