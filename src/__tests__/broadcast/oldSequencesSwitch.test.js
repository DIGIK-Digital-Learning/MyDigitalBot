// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getOldSequencesSwitch } from "@/lib/repos/organizations/organizationMessagingFeature.repo";
import * as chains from "@/lib/repos/broadcast/messageChain.repo";
import { processReadChainAfterRead } from "@/lib/services/broadcast/readChains/processReadChainAfterRead";

/*
 * #356: as sequências estão sempre disponíveis, mas as que ficaram a meio com
 * o antigo interruptor desligado não voltam a avançar sozinhas.
 */
vi.mock("@/lib/repos/organizations/organizationMessagingFeature.repo");
vi.mock("@/lib/repos/broadcast/messageChain.repo");
vi.mock("@/lib/repos/conversations/messages.repo");
vi.mock("@/lib/services/plans/planLimits");
vi.mock("@/lib/services/broadcast/readChains/sendReadChainStep");

const MESSAGE = {
  id: 1,
  organization_id: 7,
  user_id: 42,
  channel: "whatsapp",
  message_chain_id: "chain-1",
  message_chain_recipient_id: "rec-1",
  message_chain_step_id: "step-1",
  message_chain_step_index: 1,
};

const chainFrom = (created_at) =>
  chains.getMessageChainById.mockResolvedValue({
    id: "chain-1",
    organization_id: 7,
    status: "active",
    created_at,
  });

/* Chegar ao destinatário quer dizer que a sequência pode avançar. */
const advanced = () =>
  chains.getMessageChainRecipientById.mock.calls.length > 0;

beforeEach(() => {
  vi.resetAllMocks();
  chains.getMessageChainRecipientById.mockResolvedValue(null);
});

describe("processReadChainAfterRead e o antigo interruptor", () => {
  const off = { read_chains_enabled: false, updated_at: "2026-06-10T10:00:00Z" };
  const on = { ...off, read_chains_enabled: true };

  it("não avança uma sequência de antes de o desligarem", async () => {
    chainFrom("2026-06-01T10:00:00Z");
    getOldSequencesSwitch.mockResolvedValue(off);

    const result = await processReadChainAfterRead(MESSAGE);

    expect(result).toMatchObject({ ok: true, skipped: true });
    expect(advanced()).toBe(false);
    expect(getOldSequencesSwitch).toHaveBeenCalledWith(7);
  });

  it.each([
    ["criada depois de o desligarem", "2027-01-05T10:00:00Z", off],
    ["com o interruptor ligado", "2026-06-01T10:00:00Z", on],
    ["de quem nunca lhe mexeu", "2027-01-05T10:00:00Z", null],
  ])("avança uma sequência %s", async (_, createdAt, old) => {
    chainFrom(createdAt);
    getOldSequencesSwitch.mockResolvedValue(old);

    await processReadChainAfterRead(MESSAGE);

    expect(advanced()).toBe(true);
  });
});
