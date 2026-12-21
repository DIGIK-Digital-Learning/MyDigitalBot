import styles from "../broadcast.module.css";
import { formatDelayLabel } from "../lib/helpers";
import {
  MAX_CHAIN_DELAY_HOURS,
  splitDelayMinutes,
} from "../lib/chainSteps.helpers";

/*
 * Tempo de espera do passo aberto da sequência, depois de o anterior ser
 * lido. O primeiro passo não espera: só diz que é a primeira mensagem.
 */
export default function ChainDelayTools({
  activeChainStepIndex,
  activeChainStep,
  onChangeDelayPart,
  translation,
}) {
  if (activeChainStepIndex === 0) {
    return (
      <div className={styles.composerDelayTools}>
        <div className={styles.composerDelayHelp}>
          {translation("Broadcast.broadcastChain.chainFirstMessage")}
        </div>
      </div>
    );
  }

  const activeDelay = Number(
    activeChainStep?.delayAfterPreviousReadMinutes || 0,
  );

  const activeDelayParts = splitDelayMinutes(activeDelay);

  return (
    <div className={styles.composerDelayTools}>
      <div className={styles.composerDelayTitle}>
        {translation("Broadcast.broadcastChain.chainDelayBefore")}{" "}
        {activeChainStepIndex + 1}
      </div>

      <div className={styles.composerDelayInputs}>
        <label className={styles.composerDelayField}>
          <span>{translation("Broadcast.broadcastChain.chainHour")}</span>
          <input
            type="number"
            min="0"
            max={MAX_CHAIN_DELAY_HOURS}
            step="1"
            value={activeDelayParts.hours}
            onChange={(event) =>
              onChangeDelayPart(activeChainStepIndex, "hours", event.target.value)
            }
          />
        </label>

        <label className={styles.composerDelayField}>
          <span>{translation("Broadcast.broadcastChain.chainMinute")}</span>
          <input
            type="number"
            min="0"
            max="59"
            step="1"
            value={activeDelayParts.minutes}
            onChange={(event) =>
              onChangeDelayPart(
                activeChainStepIndex,
                "minutes",
                event.target.value,
              )
            }
          />
        </label>
      </div>

      <div className={styles.composerDelayHelp}>
        {formatDelayLabel(activeDelay, translation)}
      </div>
    </div>
  );
}
