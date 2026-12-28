import { SlidersHorizontal } from "lucide-react";

import { SEND_CHANNELS, USAGE_COLUMNS } from "../lib/platformAdmin.constants";
import { hasOwnLimits, selectablePlans } from "../lib/platformAdmin.helpers";
import styles from "../admin.module.css";
import ChannelConnections from "./ChannelConnections";
import DemoDeadlineCell from "./DemoDeadlineCell";
import OrganizationLimitsPanel from "./OrganizationLimitsPanel";
import UsageMeter from "./UsageMeter";

/* Uma organização: nome e canais, plano, prazo da Demo e o que já gastou. */
export default function OrganizationRow({ translation, org, plans, admin }) {
  const { busy, ownLimits } = admin;
  const limitsOpen = ownLimits.draft?.orgId === org.id;
  const attention = org.expired || org.overLimits?.length;
  const meter = (limit) => ({
    limit: org.limits?.[limit],
    own: org.ownLimits?.[limit] != null,
    ownLabel: translation("Admin.ownLimits.badge"),
  });

  return (
    <li className={`${styles.org} ${attention ? styles.orgAttention : ""}`}>
      <div className={styles.orgHead}>
        <div className={styles.orgIdentity}>
          <span className={styles.orgName}>
            <strong>{org.name}</strong>
            {org.overLimits?.length ? (
              <span className={styles.badge}>
                {translation("Admin.organizations.overLimit", {
                  count: org.overLimits.length,
                })}
              </span>
            ) : null}
            {hasOwnLimits(org) ? (
              <span className={styles.ownBadge}>{translation("Admin.ownLimits.badge")}</span>
            ) : null}
          </span>
          <span className={styles.muted}>
            #{org.id}
            {org.ownerEmail ? ` · ${org.ownerEmail}` : ""}
          </span>
        </div>

        <div className={styles.orgControls}>
          {org.expiresAt ? (
            <DemoDeadlineCell
              translation={translation}
              org={org}
              busy={busy}
              deadlines={admin.deadlines}
            />
          ) : null}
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
          <button
            type="button"
            className={styles.limitsButton}
            disabled={busy}
            aria-expanded={limitsOpen}
            aria-label={translation("Admin.ownLimits.openFor", { org: org.name })}
            onClick={() => ownLimits.toggle(org)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            {translation("Admin.ownLimits.open")}
          </button>
        </div>
      </div>

      {org.whatsappConnected === false || org.teamsConnected === false ? (
        <div className={styles.orgChannels}>
          <ChannelConnections
            translation={translation}
            org={org}
            busy={busy}
            channels={admin.channels}
          />
        </div>
      ) : null}

      <dl className={styles.meters}>
        {USAGE_COLUMNS.map(([usage, limit]) => (
          <UsageMeter
            key={usage}
            label={translation(`Admin.limits.${usage}`)}
            used={org.usage[usage]}
            {...meter(limit)}
          />
        ))}
        {SEND_CHANNELS.map((channel) => (
          <UsageMeter
            key={channel}
            label={translation("Admin.organizations.sendsTodayOn", {
              channel: channel === "whatsapp" ? "WhatsApp" : "Teams",
            })}
            used={org.usage.dailySends[channel]}
            {...meter("dailyMessagesPerChannel")}
          />
        ))}
      </dl>

      {limitsOpen ? (
        <OrganizationLimitsPanel
          translation={translation}
          org={org}
          plan={plans.find((plan) => plan.id === org.plan?.id)}
          busy={busy}
          ownLimits={ownLimits}
        />
      ) : null}
    </li>
  );
}
