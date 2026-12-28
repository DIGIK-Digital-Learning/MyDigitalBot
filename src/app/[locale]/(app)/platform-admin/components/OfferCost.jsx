import { netFromGross } from "@/lib/billing/vat";
import { estimateMonthlyCost, priceVerdict } from "@/lib/billing/costEstimate";

import { euros } from "../lib/platformAdmin.helpers";
import styles from "../admin.module.css";

const TONES = { loss: styles.costLoss, risk: styles.costRisk, ok: styles.costOk };

/* O preço sem IVA ao lado do custo estimado para a DIGIK (#332). Só avisa. */
export default function OfferCost({ translation, locale, limits, grossCents }) {
  const cost = estimateMonthlyCost(limits);
  const netCents = grossCents ? netFromGross(grossCents) : null;
  const verdict = priceVerdict(netCents, cost);
  const show = (cents) => (cents == null ? "—" : euros(cents, locale));

  return (
    <div className={`${styles.cost} ${TONES[verdict] ?? ""}`}>
      <dl className={styles.costFigures}>
        {[
          ["costNet", netCents],
          ["costTypical", cost.typicalCents],
          ["costMax", cost.maxCents],
        ].map(([key, cents]) => (
          <div key={key}>
            <dt>{translation(`Admin.offer.${key}`)}</dt>
            <dd>{show(cents)}</dd>
          </div>
        ))}
      </dl>
      {verdict ? (
        <p className={styles.costVerdict} role="status">
          {translation(`Admin.offer.verdict.${verdict}`)}
        </p>
      ) : null}
      {limits.users ? null : (
        <p className={styles.limitFacts}>{translation("Admin.offer.costNeedsUsers")}</p>
      )}
      <p className={styles.limitFacts}>{translation("Admin.offer.costNote")}</p>
    </div>
  );
}
