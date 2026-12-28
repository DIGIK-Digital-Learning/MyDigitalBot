import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import { SEND_CHANNELS, USAGE_COLUMNS } from "../lib/platformAdmin.constants";
import { hasOwnLimits, selectablePlans } from "../lib/platformAdmin.helpers";
import styles from "../admin.module.css";
import ChannelConnections from "./ChannelConnections";
import DemoDeadlineCell from "./DemoDeadlineCell";
import OrganizationLimitsPanel from "./OrganizationLimitsPanel";

/* Nome, plano, prazo e envios, além das colunas do uso. */
const COLUMN_COUNT = USAGE_COLUMNS.length + 4;

/* Uma organização: nome e canais, plano, prazo da Demo e o que já gastou. */
export default function OrganizationRow({ translation, org, plans, admin }) {
  const { busy, ownLimits } = admin;
  const limitsOpen = ownLimits.draft?.orgId === org.id;

  return (
    <>
      <tr
        className={
          org.expired || org.overLimits?.length ? styles.rowAttention : undefined
        }
      >
        <td>
          <strong>{org.name}</strong>
          <span className={styles.muted}>
            #{org.id}
            {org.ownerEmail ? ` · ${org.ownerEmail}` : ""}
          </span>
          {org.overLimits?.length ? (
            <span className={styles.badge}>
              {translation("Admin.organizations.overLimit", {
                count: org.overLimits.length,
              })}
            </span>
          ) : null}
          <ChannelConnections
            translation={translation}
            org={org}
            busy={busy}
            channels={admin.channels}
          />
        </td>
        <td>
          <select
            className={styles.select}
            value={org.plan?.id ?? ""}
            disabled={busy}
            aria-label={translation("Admin.organizations.planFor", {
              org: org.name,
            })}
            onChange={(e) => admin.switchPlan(org, e.target.value)}
          >
            {!org.plan && <option value="">—</option>}
            {/* O Interno só aparece às organizações da DIGIK. */}
            {selectablePlans(org, plans).map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
          <span className={styles.ownLimitsRow}>
            <button
              type="button"
              className={styles.linkButton}
              disabled={busy}
              aria-expanded={limitsOpen}
              aria-label={translation("Admin.ownLimits.openFor", { org: org.name })}
              onClick={() => ownLimits.toggle(org)}
            >
              {translation("Admin.ownLimits.open")}
            </button>
            {hasOwnLimits(org) ? (
              <span className={styles.ownBadge}>{translation("Admin.ownLimits.badge")}</span>
            ) : null}
          </span>
        </td>
        <td>
          <DemoDeadlineCell
            translation={translation}
            org={org}
            busy={busy}
            deadlines={admin.deadlines}
          />
        </td>
        {USAGE_COLUMNS.map(([usage, limit]) => (
          <td key={usage}>
            <UsageCounter used={org.usage[usage]} limit={org.limits?.[limit]} />
            {org.limits?.[limit] == null ? org.usage[usage] : null}
          </td>
        ))}
        <td className={styles.sends}>
          {SEND_CHANNELS.map((channel) => (
            <span key={channel}>
              {channel === "whatsapp" ? "WhatsApp" : "Teams"}{" "}
              <UsageCounter
                used={org.usage.dailySends[channel]}
                limit={org.limits?.dailyMessagesPerChannel}
              />
              {org.limits?.dailyMessagesPerChannel == null
                ? org.usage.dailySends[channel]
                : null}
            </span>
          ))}
        </td>
      </tr>
      {limitsOpen ? (
        <tr>
          <td colSpan={COLUMN_COUNT}>
            <OrganizationLimitsPanel
              translation={translation}
              org={org}
              plan={plans.find((plan) => plan.id === org.plan?.id)}
              busy={busy}
              ownLimits={ownLimits}
            />
          </td>
        </tr>
      ) : null}
    </>
  );
}
