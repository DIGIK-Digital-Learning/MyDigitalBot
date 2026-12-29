"use client";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import styles from "./broadcast.module.css";
import usePermissions from "@/app/PermissionsContext";
import { Link } from "@/i18n/navigation";
import { PERMISSIONS } from "@/lib/auth/permissions";
import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import BroadcastHeader from "./components/BroadcastHeader";
import BroadcastComposer from "./components/BroadcastComposer";
import BroadcastAttachmentInputs from "./components/BroadcastAttachmentInputs";
import RecipientsColumn from "./components/recipients/RecipientsColumn";
import SendingBanner from "./components/SendingBanner";
import useBroadcast from "./hooks/useBroadcast";

/*
 * «Enviar mensagem»: a mensagem à esquerda, os destinatários à direita e o
 * botão de enviar (ou agendar) em cima. O estado e as regras estão no
 * useBroadcast e nos hooks de cada assunto.
 */
export default function BroadcastPage() {
  const broadcast = useBroadcast();
  const { can } = usePermissions();
  const {
    translation,
    orgId,
    channel,
    setChannel,
    channelPendingKey,
    dailySends,
    canSend,
    content,
    attachments,
    recipients,
    groups,
    schedule,
    actions,
  } = broadcast;

  return (
    <div className={styles.screen}>
      <PageHeader
        title={translation("Broadcast.pageTitle")}
        subtitle={translation("Broadcast.pageSubtitle")}
      />

      <BroadcastHeader
        channel={channel}
        setChannel={setChannel}
        selectedCount={
          groups.isGroupAudience
            ? groups.selectedGroups.size
            : recipients.selected.size
        }
        sending={actions.sending}
        canSend={canSend}
        dailyCounter={
          <UsageCounter
            used={dailySends.used}
            limit={dailySends.limit}
            label={translation("Plans.usage.dailyLabel")}
            hint={translation("Plans.usage.dailyHint", {
              time: dailySends.resetTime,
            })}
          />
        }
        dailyCounterLabel={
          dailySends.limit !== null && dailySends.used !== null
            ? translation("Plans.usage.dailyShort")
            : null
        }
        deliveryMode={schedule.deliveryMode}
        scheduleActionLabel={schedule.scheduleActionLabel}
        onPrimaryClick={
          schedule.deliveryMode === "schedule"
            ? actions.handleSchedule
            : actions.handleSend
        }
        translation={translation}
      />

      {channelPendingKey ? (
        <p className={styles.whatsappPending} role="status">
          {translation(`ChannelPending.sendDisabled${channelPendingKey}`)}{" "}
          {/* O Tenant ID é o próprio cliente que o preenche (#344). */}
          {channelPendingKey === "TeamsTenant" &&
          can(PERMISSIONS.SETTINGS_INTEGRATIONS) ? (
            <Link href="/settings/integrations">
              {translation("ChannelPending.bannerTeamsTenantLink")}
            </Link>
          ) : null}
        </p>
      ) : null}

      <BroadcastAttachmentInputs
        attachments={attachments}
        orgId={orgId}
        composerFiles={content.composerFiles}
        translation={translation}
      />

      {actions.sendWaiting && (
        <SendingBanner
          count={recipients.selected.size}
          deliveryMode={schedule.deliveryMode}
          translation={translation}
        />
      )}

      {/* Enquanto o servidor não responde, a mensagem e os destinatários não mudam. */}
      <div
        className={styles.columns}
        inert={actions.sendWaiting}
        aria-busy={actions.sendWaiting}
        data-testid="broadcast-columns"
      >
        <div className={styles.leftCol}>
          <BroadcastComposer broadcast={broadcast} />
        </div>

        <div className={styles.rightCol}>
          <RecipientsColumn
            channel={channel}
            recipients={recipients}
            groups={groups}
            translation={translation}
          />
        </div>
      </div>
    </div>
  );
}
