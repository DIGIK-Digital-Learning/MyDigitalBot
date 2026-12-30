import { Loader2 } from "lucide-react";

import ChannelSwitch from "./ChannelSwitch";
import DailySends from "./DailySends";
import styles from "../broadcast.module.css";
import usePermissions from "@/app/PermissionsContext";
import { sendPermissionFor } from "@/lib/auth/permissions";

export default function BroadcastHeader({
  channel,
  setChannel,
  selectedCount,
  sending,
  canSend,
  dailySends = null,
  deliveryMode,
  scheduleActionLabel,
  onPrimaryClick,
  translation,
}) {
  /* O envio pede a permissão do canal escolhido (#247). */
  const { can, lock } = usePermissions();
  const sendPermission = sendPermissionFor(channel);

  return (
    <div className={styles.headerRow}>
      <ChannelSwitch
        channel={channel}
        setChannel={setChannel}
        translation={translation}
      />

      <div className={styles.actionsRight}>
        <DailySends dailySends={dailySends} translation={translation} />

        <div className={styles.selectedLabel}>
          {translation("Broadcast.selected")} <strong>{selectedCount}</strong>
        </div>

        {/* A enviar: rodinha no botão até se fechar o resultado. */}
        <button
          onClick={onPrimaryClick}
          disabled={sending || !canSend || !can(sendPermission)}
          aria-busy={sending}
          {...lock(sendPermission)}
          className={`${styles.primaryBtn} ${styles.primaryBtnWithIcon}`}
        >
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
      </div>
    </div>
  );
}
