import { describe, expect, it, vi } from "vitest";

/*
 * «Criada por» nas Mensagens agendadas mostra o email de quem criou, e nunca
 * o identificador da conta.
 */

vi.mock("@/lib/repos/broadcast/messageChain.repo", () => ({}));
vi.mock("@/lib/repos/broadcast/scheduledBroadcasts.repo", () => ({}));
vi.mock("@/lib/repos/plans/adminDailySends.repo", () => ({}));
vi.mock("@/lib/repos/organizations/organizationMembers.repo", () => ({}));
vi.mock("@/lib/services/audit/recordAuditEvent", () => ({}));
vi.mock("@/lib/services/broadcast/scheduledPayload", () => ({}));
vi.mock("@/lib/services/broadcast/whatsappChannel", () => ({}));
vi.mock("@/lib/services/plans/planLimits", () => ({}));

import {
  creatorLabel,
  normalizeBroadcast,
  normalizeChain,
} from "@/app/[locale]/(app)/broadcast/scheduled/lib/scheduled.helpers";
import { creatorEmails } from "@/lib/services/broadcast/creatorEmails";
import { listOpenChains } from "@/lib/services/broadcast/readChains/openChains";
import { listScheduledBroadcasts } from "@/lib/services/broadcast/scheduledBroadcasts.service";

const accounts = { ana: { email: "ana@example.com" }, saiu: null };
const lookup = () => vi.fn(async () => accounts);
const t = (key) => key;

describe("creatorEmails", () => {
  it("procura cada conta uma só vez e ignora as mensagens sem autor", async () => {
    const getAuthUsersInfo = lookup();
    const emails = await creatorEmails(["ana", null, "ana", "saiu"], {
      deps: { getAuthUsersInfo },
    });

    expect(emails).toEqual({ ana: "ana@example.com" });
    expect(getAuthUsersInfo).toHaveBeenCalledExactlyOnceWith(["ana", "saiu"]);
  });

  it("sem autores não procura nada", async () => {
    const getAuthUsersInfo = lookup();
    expect(await creatorEmails([null], { deps: { getAuthUsersInfo } })).toEqual({});
    expect(getAuthUsersInfo).not.toHaveBeenCalled();
  });

  it("se a procura falhar, a lista abre sem os emails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const getAuthUsersInfo = vi.fn(async () => {
      throw new Error("sem ligação");
    });
    expect(await creatorEmails(["ana"], { deps: { getAuthUsersInfo } })).toEqual({});
    warn.mockRestore();
  });
});

describe("«Criada por»", () => {
  it("nas agendadas: email, conta desconhecida ou traço", async () => {
    const getOrgScheduledBroadcasts = vi.fn(async () => [
      { id: 1, created_by_user_id: "ana" },
      { id: 2, created_by_user_id: "saiu" },
      { id: 3, created_by_user_id: null },
    ]);
    const rows = await listScheduledBroadcasts(7, {
      source: "manual",
      deps: { getOrgScheduledBroadcasts, getAuthUsersInfo: lookup() },
    });

    expect(getOrgScheduledBroadcasts).toHaveBeenCalledWith(7, { source: "manual" });
    expect(rows.map(normalizeBroadcast).map((row) => creatorLabel(row, t))).toEqual([
      "ana@example.com",
      "Table.unknownCreator",
      "-",
    ]);
  });

  it("nas sequências também", async () => {
    const chain = (id, creator) => ({
      id,
      channel: "teams",
      status: "scheduled",
      created_by_user_id: creator,
    });
    const chains = await listOpenChains(7, {
      deps: {
        listOpenMessageChains: async () => [chain("a", "ana"), chain("b", "saiu")],
        getAuthUsersInfo: lookup(),
      },
    });

    expect(chains.map(normalizeChain).map((row) => creatorLabel(row, t))).toEqual([
      "ana@example.com",
      "Table.unknownCreator",
    ]);
  });
});
