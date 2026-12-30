import {
  ChartColumn,
  ListChecks,
  ListOrdered,
  MessageCircleQuestionMark,
  MessageSquareText,
  Pencil,
  Users,
} from "lucide-react";

import WhatsAppPhone from "@/app/components/WhatsAppPhone/WhatsAppPhone";

import { getChannelLabel } from "../../lib/broadcastResults.helpers";
import { formatDelayLabel, timeSlotOf } from "../../lib/helpers";
import { reviewMessages } from "../../lib/review.helpers";
import styles from "../../broadcast.module.css";
import SendButton from "../SendButton";
import SendsLeft from "../SendsLeft";
import DeliveryPanel from "./DeliveryPanel";
import MessagePreview from "./MessagePreview";
import RecipientNames from "./RecipientNames";

/* Os nomes e os ícones dos tipos, iguais aos do primeiro passo. */
const KINDS = {
  message: ["Broadcast.start.blank", MessageSquareText],
  quiz: ["Broadcast.start.quiz", ListChecks],
  survey: ["Broadcast.start.survey", ChartColumn],
  open: ["Broadcast.start.question", MessageCircleQuestionMark],
};
const CHAIN = ["Broadcast.broadcastChain.title", ListOrdered];

/* Dentro de uma sequência, a mensagem livre chama-se só «Mensagem». */
const chainKindLabel = (kind) =>
  kind === "message"
    ? "Broadcast.broadcastChain.stepKindMessage"
    : KINDS[kind][0];

function EditButton({ label, onClick, disabled, translation }) {
  return (
    <button
      type="button"
      className={styles.reviewEditBtn}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
    >
      <Pencil size={13} aria-hidden="true" />
      {translation("Broadcast.review.change")}
    </button>
  );
}

function Fact({ icon: Icon, title, edit, testId, children }) {
  return (
    <section className={styles.reviewFact} data-testid={testId}>
      <span className={styles.startCardIcon} aria-hidden="true">
        <Icon size={20} />
      </span>
      <h2 className={styles.startCardTitle}>{title}</h2>
      {edit}
      {children}
    </section>
  );
}

/*
 * Último passo (#353): o canal e as pessoas, a mensagem como vai chegar e, ao
 * lado, quando sai e o botão de enviar. Cada parte tem um atalho para a
 * corrigir. Nada se envia sem passar por aqui.
 */
export default function ReviewStep({ broadcast }) {
  const {
    translation,
    channel,
    planLimits,
    planUsage,
    dailySends,
    scheduledFull,
    steps,
    canSend,
    sampleName,
    previewTime,
    messageType,
    chain,
    content,
    recipients,
    groups,
    schedule,
    actions,
  } = broadcast;

  const { chainMode } = chain;
  const messages = reviewMessages({ messageType, chain, content });
  const [typeLabel, TypeIcon] = chainMode ? CHAIN : KINDS[messages[0].kind];

  const names = groups.isGroupAudience
    ? groups.chosenGroups.map(
        (group) => group.name || translation("Broadcast.groups.unnamed"),
      )
    : recipients.selectedUsers.map(
        (user) => user.name || translation("Common.none"),
      );

  /* A hora do balão é a do envio: agora ou a que está marcada. */
  const time =
    schedule.deliveryMode === "schedule"
      ? timeSlotOf(schedule.scheduledFor)
      : previewTime;

  /* A mensagem e os destinatários corrigem-se no mesmo passo. */
  const editButton = (key, step) => (
    <EditButton
      label={translation(`Broadcast.review.edit.${key}`)}
      onClick={() => steps.open(step)}
      disabled={actions.sending}
      translation={translation}
    />
  );

  return (
    <div className={styles.reviewStep}>
      <div className={`${styles.panel} ${styles.reviewMain}`}>
        <div className={styles.reviewFacts}>
          <Fact
            icon={TypeIcon}
            title={getChannelLabel(channel)}
            edit={editButton("type", "type")}
            testId="review-type"
          >
            <span className={styles.reviewFactHint}>
              {translation(typeLabel)}
            </span>
          </Fact>

          <Fact
            icon={Users}
            title={translation(
              groups.isGroupAudience
                ? "Broadcast.review.groups"
                : "Broadcast.review.people",
              { count: names.length },
            )}
            edit={editButton("recipients", "message")}
          >
            <RecipientNames names={names} translation={translation} />
          </Fact>
        </div>

        <section className={styles.reviewMessage}>
          <div className={styles.reviewHead}>
            <h2 className={styles.reviewTitle}>
              {chainMode
                ? translation("Broadcast.review.messages", {
                    count: messages.length,
                  })
                : translation("Broadcast.message")}
            </h2>
            {editButton("message", "message")}
          </div>

          <div className={`${styles.phoneWrap} ${styles.reviewPhone}`}>
            <WhatsAppPhone
              contactName={sampleName}
              variant={channel === "teams" ? "teams" : "whatsapp"}
            >
              {messages.map((item, index) => (
                <div
                  key={chainMode ? chain.chainSteps[index].id : "message"}
                  className={styles.reviewItem}
                >
                  {chainMode ? (
                    <p className={styles.reviewDivider}>
                      <strong>
                        {index + 1}. {translation(chainKindLabel(item.kind))}
                      </strong>
                      {item.delayMinutes === null ? null : (
                        <span>
                          {formatDelayLabel(item.delayMinutes, translation)}
                        </span>
                      )}
                    </p>
                  ) : null}

                  <MessagePreview
                    item={item}
                    time={index === 0 ? time : null}
                    translation={translation}
                  />
                </div>
              ))}
            </WhatsAppPhone>
          </div>
        </section>
      </div>

      <div className={styles.panel}>
        <div className={styles.reviewDelivery}>
          <h2 className={styles.reviewTitle}>
            {translation("Broadcast.review.when")}
          </h2>

          <DeliveryPanel
            schedule={schedule}
            sending={actions.sending}
            isChain={chainMode}
            planLimits={planLimits}
            planUsage={planUsage}
            scheduledFull={scheduledFull}
            translation={translation}
          />

          {dailySends.warning ? (
            <div className={styles.composerWarning} role="status">
              {dailySends.warning}
            </div>
          ) : (
            <SendsLeft
              dailySends={dailySends}
              channel={channel}
              translation={translation}
            />
          )}

          <SendButton
            channel={channel}
            sending={actions.sending}
            canSend={canSend}
            deliveryMode={schedule.deliveryMode}
            scheduleActionLabel={schedule.scheduleActionLabel}
            onClick={actions.submit}
            translation={translation}
          />
        </div>
      </div>
    </div>
  );
}
