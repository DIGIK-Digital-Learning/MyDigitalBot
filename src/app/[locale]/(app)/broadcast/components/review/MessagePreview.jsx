import { Check } from "lucide-react";

import {
  WhatsAppBubble,
  WhatsAppButton,
} from "@/app/components/WhatsAppPhone/WhatsAppPhone";

import styles from "../../broadcast.module.css";
import { BubbleImages, FileBubbles } from "../ComposerAttachments";
import LinkButtonPreview, {
  LinkBubblesPreview,
  LinksInTextNote,
} from "../LinkButtonPreview";
import MessageText from "./MessageText";

/*
 * Uma mensagem como a pessoa a vai receber, dentro do telemóvel: balão com
 * imagens e texto, opções, anexos e links. Só para ver, sem nada para mexer.
 */
export default function MessagePreview({ item, time, translation }) {
  const hasText = Boolean(item.text?.trim());

  return (
    <>
      {hasText || item.images.length ? (
        <WhatsAppBubble time={time}>
          <BubbleImages imageFiles={item.images} translation={translation} />
          {hasText ? (
            <MessageText
              text={item.text}
              links={item.links}
              translation={translation}
            />
          ) : null}
        </WhatsAppBubble>
      ) : null}

      {item.options.map((option, index) => (
        <WhatsAppButton key={index} className={styles.reviewOption}>
          {option.label}
          {option.correct ? (
            <span className={styles.reviewCorrect}>
              <Check size={13} aria-hidden="true" />
              {translation("Broadcast.review.correct")}
            </span>
          ) : null}
        </WhatsAppButton>
      ))}

      <LinkButtonPreview
        linkButton={item.linkPlan.button}
        translation={translation}
      />
      <LinksInTextNote
        labels={item.linkPlan.inTextLabels}
        translation={translation}
      />

      <FileBubbles
        videoFiles={item.videos}
        otherFiles={item.documents}
        translation={translation}
      />

      <LinkBubblesPreview
        bubbles={item.linkPlan.bubbles}
        time={time}
        translation={translation}
      />

      {/* O endereço de cada link não se vê na mensagem, mas é bom conferi-lo. */}
      {item.links.map((link) => (
        <p key={link.key} className={styles.reviewNote}>
          {link.label}: {link.destinationUrl}
        </p>
      ))}

      {item.expectedAnswer ? (
        <p className={styles.reviewNote}>
          {translation("Broadcast.review.expectedAnswer")}:{" "}
          {item.expectedAnswer}
        </p>
      ) : null}
    </>
  );
}
