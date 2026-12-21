/*
 * #248 parte 2: o cron diário avisa o dono quando faltam 3 dias ou menos
 * para a Demo acabar. Um aviso por fim de Demo: se a DIGIK der mais dias,
 * o fim muda e há um aviso novo para o fim novo.
 */
import {
  claimDemoEndingNotice,
  getOwnerContact,
  listSelfSignupOrganizationsWithPlanDuration,
  releaseDemoEndingNotice,
} from "@/lib/repos/plans/demoEnding.repo";
import { sendEmail } from "@/lib/email/mailjet";
import { demoEndingEmail } from "@/lib/email/demoEndingEmail";
import { planExpiresAt } from "@/lib/services/plans/planLimits";

const DAY_MS = 24 * 60 * 60 * 1000;

/* O link do email: o site público (NEXT_PUBLIC_SITE_URL permite outro domínio). */
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://mydigitalbot.com").replace(/\/+$/, "");

/*
 * O cron corre uma vez por dia. Com uma janela de 3 dias, o aviso sai entre
 * 2 e 3 dias antes do fim, seja qual for a hora a que a Demo começou.
 */
export const NOTICE_WINDOW_MS = 3 * DAY_MS;

const defaultDeps = {
  listOrganizations: listSelfSignupOrganizationsWithPlanDuration,
  claim: claimDemoEndingNotice,
  release: releaseDemoEndingNotice,
  getOwner: getOwnerContact,
  sendEmail,
};

export function demoEndingDue(org, now = new Date()) {
  const endsAt = planExpiresAt(org.plan_started_at, org.plan?.duration_days);
  if (!endsAt) return null;
  const left = endsAt.getTime() - now.getTime();
  if (left <= 0 || left > NOTICE_WINDOW_MS) return null;
  if (
    org.demo_end_notice_for &&
    new Date(org.demo_end_notice_for).getTime() === endsAt.getTime()
  ) {
    return null;
  }
  return endsAt;
}

export async function sendDemoEndingNotices({
  now = new Date(),
  appUrl = SITE_URL,
  deps = {},
} = {}) {
  const d = { ...defaultDeps, ...deps };
  const result = { checked: 0, sent: 0, failed: 0 };

  const organizations = await d.listOrganizations();
  result.checked = organizations.length;

  for (const org of organizations) {
    const endsAt = demoEndingDue(org, now);
    if (!endsAt) continue;

    const endsAtIso = endsAt.toISOString();
    if (!(await d.claim(org.id, endsAtIso))) continue;

    try {
      const owner = await d.getOwner(org.owner_user_id);
      if (!owner) throw new Error("Owner has no email");

      const email = demoEndingEmail({
        locale: org.locale,
        name: owner.name,
        company: org.name,
        endsAt,
        appUrl,
      });

      await d.sendEmail({
        to: { email: owner.email, name: owner.name },
        subject: email.subject,
        html: email.html,
        text: email.text,
        customId: `demo-ending-${org.id}`,
      });
      result.sent += 1;
    } catch (error) {
      result.failed += 1;
      console.error("[DemoEnding] email failed", {
        organizationId: org.id,
        message: error?.message || String(error),
      });
      try {
        await d.release(org.id, org.demo_end_notice_for ?? null);
      } catch (releaseError) {
        console.error("[DemoEnding] could not release notice", {
          organizationId: org.id,
          message: releaseError?.message || String(releaseError),
        });
      }
    }
  }

  return result;
}
