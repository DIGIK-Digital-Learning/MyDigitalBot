import { Check } from "lucide-react";

import styles from "../broadcast.module.css";

/*
 * Em que passo se está (#351). Os passos por onde já se passou abrem-se daqui,
 * sem perder nada; os outros só mostram o que falta.
 *
 * `steps`: [{ key, label, done, onOpen }], com onOpen só nos que dá para abrir.
 */
export default function BroadcastSteps({ steps, current, disabled, translation }) {
  return (
    <nav aria-label={translation("Broadcast.steps.label")}>
      <ol className={styles.steps}>
        {steps.map((step, index) => {
          const active = step.key === current;
          const content = (
            <>
              <span className={styles.stepNumber} aria-hidden="true">
                {step.done && !active ? <Check size={14} /> : index + 1}
              </span>
              {step.label}
            </>
          );

          return (
            <li
              key={step.key}
              className={`${styles.step} ${active ? styles.stepActive : ""} ${
                step.done && !active ? styles.stepDone : ""
              }`}
              aria-current={active ? "step" : undefined}
            >
              {!active && step.onOpen ? (
                <button
                  type="button"
                  className={styles.stepBtn}
                  onClick={step.onOpen}
                  disabled={disabled}
                >
                  {content}
                </button>
              ) : (
                <span className={styles.stepBtn}>{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
