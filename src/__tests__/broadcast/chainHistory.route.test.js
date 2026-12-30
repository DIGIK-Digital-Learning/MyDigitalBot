import { beforeEach, describe, expect, it, vi } from "vitest";

/* GET /api/message-chains/history (#355): o que aceita e a quem responde. */

const mocks = vi.hoisted(() => ({
  requireOwnedOrg: vi.fn(),
  listClosedChains: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({
  requireOwnedOrg: mocks.requireOwnedOrg,
  handleApiError: (err) => {
    throw err;
  },
}));
vi.mock("@/lib/services/broadcast/readChains/openChains", () => ({
  listClosedChains: mocks.listClosedChains,
}));

import { GET } from "@/app/api/message-chains/history/route";
import { PERMISSIONS } from "@/lib/auth/permissions";

const get = (query) =>
  GET(new Request(`http://localhost/api/message-chains/history?${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireOwnedOrg.mockResolvedValue({ orgId: 7 });
  mocks.listClosedChains.mockResolvedValue({ items: [], nextBefore: null });
});

describe("GET /api/message-chains/history", () => {
  it("pede a permissão de ver as agendadas e usa a organização confirmada", async () => {
    const before = "2026-02-01T09:00:00.123456+00:00";
    const response = await get(
      new URLSearchParams({ orgId: "7", status: "failed", before }),
    );

    expect(response.status).toBe(200);
    expect(mocks.requireOwnedOrg).toHaveBeenCalledWith("7", {
      permission: PERMISSIONS.SCHEDULED_VIEW,
    });
    expect(mocks.listClosedChains).toHaveBeenCalledWith(7, {
      status: "failed",
      before,
    });
  });

  it("sem acesso, não lê nada", async () => {
    mocks.requireOwnedOrg.mockResolvedValue({
      error: new Response(null, { status: 403 }),
    });

    expect((await get("orgId=8")).status).toBe(403);
    expect(mocks.listClosedChains).not.toHaveBeenCalled();
  });

  it.each(["", "orgId=7&status=active", "orgId=7&before=ontem"])(
    "recusa um pedido inválido (%s)",
    async (query) => {
      expect((await get(query)).status).toBe(400);
      expect(mocks.listClosedChains).not.toHaveBeenCalled();
    },
  );
});
