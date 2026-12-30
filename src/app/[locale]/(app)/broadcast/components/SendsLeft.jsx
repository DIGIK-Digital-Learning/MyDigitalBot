import { getChannelLabel } from "../lib/broadcastResults.helpers";
import styles from "../broadcast.module.css";

/*
 * Quantos envios restam hoje no canal e quantos este gasta (#188): 1 por
 * mensagem, seja para quantas pessoas for. Nada se o plano não tem limite.
 */
export default function SendsLeft({ dailySends, channel, translation }) {
  if (!dailySends || dailySends.remaining === null) return null;

  return (
    <p className={styles.sendsLeft} data-testid="sends-left">
      <strong>
        {translation("Broadcast.chosen.sendsLeft", {
          remaining: dailySends.remaining,
          channel: getChannelLabel(channel),
        })}
      </strong>{" "}
      {translation("Broadcast.chosen.sendCost", { count: dailySends.needed })}
    </p>
  );
}
