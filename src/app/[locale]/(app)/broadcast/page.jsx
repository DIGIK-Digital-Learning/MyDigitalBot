"use client";

import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import styles from "./broadcast.module.css";
import usePermissions from "@/app/PermissionsContext";
import { Link } from "@/i18n/navigation";
import { PERMISSIONS } from "@/lib/auth/permissions";

import BroadcastHeader from "./components/BroadcastHeader";
import BroadcastSteps from "./components/BroadcastSteps";
import ChannelSwitch from "./components/ChannelSwitch";
import DailySends from "./components/DailySends";
import StartMenu from "./components/StartMenu";
import BroadcastComposer from "./components/BroadcastComposer";
import BroadcastAttachmentInputs from "./components/BroadcastAttachmentInputs";
import RecipientsColumn from "./components/recipients/RecipientsColumn";
import ReviewStep from "./components/review/ReviewStep";
import SendingBanner from "./components/SendingBanner";
import useBroadcast from "./hooks/useBroadcast";

/*
 * «Enviar mensagem», por passos (#351): o canal e o tipo, a mensagem e quem a
 * recebe, lado a lado, e rever antes de enviar (#353). O estado e as regras
 * estão no useBroadcast e nos hooks de cada assunto.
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
    steps,
    selectedCount,
    messageType,
    content,
    attachments,
    recipients,
    groups,
    schedule,
    actions,
  } = broadcast;

  const { step } = steps;
  const screenRef = useRef(null);

  /* Cada passo começa no topo, mesmo que o anterior estivesse a meio. */
  useEffect(() => {
    screenRef.current?.scrollIntoView?.({ block: "start" });
  }, [step]);

  const stepList = [
    ["type", messageType.composeMode !== null],
    ["message", steps.canOpen.review],
    ["review", false],
  ].map(([key, done]) => ({
    key,
    label: translation(`Broadcast.steps.${key}`),
    done: done && steps.canOpen[key],
    onOpen: steps.canOpen[key] ? () => steps.open(key) : null,
  }));

  const dailySendsCounter = (
    <DailySends dailySends={dailySends} translation={translation} />
  );

  return (
    <div className={styles.screen} ref={screenRef}>
      <PageHeader
        title={translation("Broadcast.pageTitle")}
        subtitle={translation("Broadcast.pageSubtitle")}
      />

      <div className={styles.headerRow}>
        <BroadcastSteps
          steps={stepList}
          current={step}
          disabled={actions.sending}
          translation={translation}
        />

        {step === "review" ? (
          <div className={styles.actionsRight}>
            {dailySendsCounter}
            <button
              type="button"
              className={styles.stepBackBtn}
              onClick={() => steps.open("message")}
              disabled={actions.sending}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              {translation("Broadcast.steps.backToMessage")}
            </button>
          </div>
        ) : null}
      </div>

      {step === "message" ? (
        <BroadcastHeader
          info={
            <>
              {dailySendsCounter}
              <div className={styles.selectedLabel} role="status">
                {translation("Broadcast.selected")}{" "}
                <strong>{selectedCount}</strong>
              </div>
            </>
          }
          next={{
            label: translation("Broadcast.steps.toReview"),
            onClick: () => steps.open("review"),
            disabled: !steps.canOpen.review,
          }}
        >
          <ChannelSwitch
            channel={channel}
            setChannel={setChannel}
            translation={translation}
          />
        </BroadcastHeader>
      ) : null}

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
          count={selectedCount}
          deliveryMode={schedule.deliveryMode}
          translation={translation}
        />
      )}

      {/* Enquanto o servidor não responde, nada muda no ecrã. */}
      <div
        inert={actions.sendWaiting}
        aria-busy={actions.sendWaiting}
        data-testid="broadcast-step"
      >
        {step === "type" ? (
          <StartMenu
            channel={channel}
            setChannel={setChannel}
            chosen={messageType.composeMode}
            onChoose={(type) => {
              messageType.chooseType(type);
              steps.open("message");
            }}
            dailySends={dailySendsCounter}
            translation={translation}
          />
        ) : null}

        {step === "message" ? (
          <div className={styles.messageStep}>
            <BroadcastComposer broadcast={broadcast} />

            <div className={styles.recipientsCol}>
              <RecipientsColumn
                channel={channel}
                recipients={recipients}
                groups={groups}
                translation={translation}
              />
            </div>
          </div>
        ) : null}

        {step === "review" ? <ReviewStep broadcast={broadcast} /> : null}
      </div>
    </div>
  );
}
