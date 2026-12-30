import styles from "../broadcast.module.css";

const CHANNELS = [
  ["teams", "Teams"],
  ["whatsapp", "WhatsApp"],
];

/* Teams | WhatsApp: no primeiro passo e por cima da mensagem. */
export default function ChannelSwitch({ channel, setChannel, translation }) {
  return (
    <div
      className={styles.channelSwitch}
      role="group"
      aria-label={translation("Broadcast.steps.channel")}
    >
      {CHANNELS.map(([key, name]) => (
        <button
          key={key}
          type="button"
          className={`${styles.channelBtn} ${
            channel === key ? styles.channelBtnActive : ""
          }`}
          aria-pressed={channel === key}
          onClick={() => setChannel(key)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
