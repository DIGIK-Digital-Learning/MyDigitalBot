import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/repos/plans/demoEnding.repo", () => ({
  listSelfSignupOrganizationsWithPlanDuration: vi.fn(),
  claimDemoEndingNotice: vi.fn(),
  releaseDemoEndingNotice: vi.fn(),
  getOwnerContact: vi.fn(),
}));
vi.mock("@/lib/email/mailjet", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/services/plans/planLimits", () => ({
  planExpiresAt: (startedAt, days) =>
    startedAt && days ? new Date(new Date(startedAt).getTime() + days * 86400000) : null,
}));

import {
  demoEndingDue,
  sendDemoEndingNotices,
} from "@/lib/services/plans/demoEnding.service";
import { demoEndingEmail } from "@/lib/email/demoEndingEmail";

const NOW = new Date("2026-12-20T09:00:00Z");
const DAY = 86400000;

function org(startOffsetDays, extra = {}) {
  return {
    id: 7,
    name: "Empresa <X>",
    locale: "pt",
    owner_user_id: "u1",
    plan_started_at: new Date(NOW.getTime() - startOffsetDays * DAY).toISOString(),
    demo_end_notice_for: null,
    plan: { name: "Demo", duration_days: 7 },
    ...extra,
  };
}

function deps(orgs, over = {}) {
  return {
    listOrganizations: vi.fn(async () => orgs),
    claim: vi.fn(async () => true),
    release: vi.fn(async () => {}),
    getOwner: vi.fn(async () => ({ email: "dono@empresa.pt", name: "Joana Silva" })),
    sendEmail: vi.fn(async () => ({})),
    ...over,
  };
}

describe("aviso «A tua Demo acaba» (#248)", () => {
  it("só entra na janela dos últimos 3 dias", () => {
    expect(demoEndingDue(org(1), NOW)).toBeNull(); // faltam 6 dias
    expect(demoEndingDue(org(4.5), NOW)).toBeInstanceOf(Date); // faltam 2,5
    expect(demoEndingDue(org(8), NOW)).toBeNull(); // já acabou
  });

  it("não repete para o mesmo fim, mas avisa outra vez se a Demo for prolongada", () => {
    const o = org(5);
    const end = demoEndingDue(o, NOW);
    expect(demoEndingDue({ ...o, demo_end_notice_for: end.toISOString() }, NOW)).toBeNull();
    const older = new Date(end.getTime() - 7 * DAY).toISOString();
    expect(demoEndingDue({ ...o, demo_end_notice_for: older }, NOW)).toBeInstanceOf(Date);
  });

  it("envia ao dono, com o fim da Demo marcado antes de enviar", async () => {
    const d = deps([org(5), org(1, { id: 8 })]);
    const result = await sendDemoEndingNotices({ now: NOW, appUrl: "https://app.test", deps: d });
    expect(result).toEqual({ checked: 2, sent: 1, failed: 0 });
    expect(d.claim).toHaveBeenCalledTimes(1);
    expect(d.claim.mock.calls[0][0]).toBe(7);
    const sent = d.sendEmail.mock.calls[0][0];
    expect(sent.to).toEqual({ email: "dono@empresa.pt", name: "Joana Silva" });
    expect(sent.customId).toBe("demo-ending-7");
    expect(sent.subject).toMatch(/^A tua Demo do MyDigitalBot acaba a /);
    expect(sent.html).toContain("Empresa &lt;X&gt;");
    expect(sent.html).toContain("https://app.test/pt/dashboard");
  });

  it("se outra execução já marcou, não envia", async () => {
    const d = deps([org(5)], { claim: vi.fn(async () => false) });
    const result = await sendDemoEndingNotices({ now: NOW, deps: d });
    expect(result.sent).toBe(0);
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  it("se o email falhar, desmarca para tentar no dia seguinte", async () => {
    const d = deps([org(5)], { sendEmail: vi.fn(async () => { throw new Error("mailjet"); }) });
    const result = await sendDemoEndingNotices({ now: NOW, deps: d });
    expect(result).toEqual({ checked: 1, sent: 0, failed: 1 });
    expect(d.release).toHaveBeenCalledWith(7, null);
  });

  it("em inglês para organizações em inglês", () => {
    const email = demoEndingEmail({
      locale: "en", name: "John Smith", company: "Acme",
      endsAt: new Date("2026-12-24T15:30:00Z"), appUrl: "https://x.test",
    });
    expect(email.subject).toBe("Your MyDigitalBot Demo ends on 24 December at 15:30");
    expect(email.text).toContain("Hi John,");
    expect(email.html).toContain("https://x.test/en/dashboard");
  });

  it("em português, com a hora de Lisboa", () => {
    const email = demoEndingEmail({
      locale: "pt", name: "Joana Silva", company: "Acme",
      endsAt: new Date("2026-12-24T15:30:00Z"), appUrl: "https://x.test",
    });
    expect(email.subject).toBe("A tua Demo do MyDigitalBot acaba a 24 de dezembro às 15:30");
  });
});
