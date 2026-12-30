import {
  ChartColumn,
  ListChecks,
  MessageCircleQuestionMark,
  MessageSquareText,
} from "lucide-react";

import ChannelSwitch from "./ChannelSwitch";
import styles from "../broadcast.module.css";

const TYPES = [
  ["blank", MessageSquareText],
  ["quiz", ListChecks],
  ["survey", ChartColumn],
  ["question", MessageCircleQuestionMark],
];

/**
 * Primeiro passo (#351): só o canal e o tipo de mensagem (mensagem livre,
 * quiz, sondagem ou pergunta aberta). As pessoas escolhem-se depois. A
 * abertura da janela não é um tipo: vai automaticamente a quem está fora das
 * 24 horas, e o corpo edita-se em Definições.
 */
export default function StartMenu({
  channel,
  setChannel,
  chosen = null,
  onChoose,
  dailySends = null,
  translation,
}) {
  return (
    <div className={`${styles.panel} ${styles.startMenu}`} data-testid="start-menu">
      <section>
        <h2 className={styles.startTitle}>
          {translation("Broadcast.start.channelTitle")}
        </h2>
        <div className={styles.startChannel}>
          <ChannelSwitch
            channel={channel}
            setChannel={setChannel}
            translation={translation}
          />
          {dailySends}
        </div>
      </section>

      <section>
        <h2 className={styles.startTitle}>
          {translation("Broadcast.start.title")}
        </h2>
        <p className={styles.startHint}>{translation("Broadcast.start.hint")}</p>

        <div className={styles.startGrid}>
          {TYPES.map(([key, Icon]) => (
            <button
              key={key}
              type="button"
              className={`${styles.startCard} ${
                chosen === key ? styles.startCardChosen : ""
              }`}
              data-testid={`start-card-${key}`}
              aria-pressed={chosen === key}
              onClick={() => onChoose(key)}
            >
              <span className={styles.startCardIcon} aria-hidden="true">
                <Icon size={22} />
              </span>
              <span className={styles.startCardText}>
                <span className={styles.startCardTitle}>
                  {translation(`Broadcast.start.${key}`)}
                </span>
                <span className={styles.startCardHint}>
                  {translation(`Broadcast.start.${key}Hint`)}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
