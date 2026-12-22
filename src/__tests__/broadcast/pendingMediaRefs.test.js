// @vitest-environment node
import { describe, expect, it } from "vitest";

import { getPendingMessageRefs } from "@/lib/repos/broadcast/broadcastMedia.repo";
import { findMediaUsage } from "@/lib/services/media/broadcastMedia.service";

/* Cliente do Supabase em memória: aplica os filtros às linhas de cada tabela. */
function fakeAdmin(tables) {
  return {
    from(table) {
      let rows = tables[table] || [];
      const query = {
        select: () => query,
        order: () => query,
        eq: (key, value) => ((rows = rows.filter((r) => r[key] === value)), query),
        in: (key, values) => ((rows = rows.filter((r) => values.includes(r[key]))), query),
        gt: (key, value) => ((rows = rows.filter((r) => r[key] > value)), query),
        range: (from, to) => ((rows = rows.slice(from, to + 1)), query),
        then: (resolve) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  };
}

const PATH = "broadcasts/7/1727860000000-abc123-manual.pdf";
const row = (fields = {}) => ({
  id: 1,
  org_id: 7,
  status: "pending",
  expires_at: "2999-01-01T00:00:00.000Z",
  payload: { imageUrls: [`https://x.supabase.co/storage/v1/object/public/broadcast-media/${PATH}`] },
  ...fields,
});
const usage = async (rows) =>
  findMediaUsage(PATH, await getPendingMessageRefs(fakeAdmin({ pending_outreach: rows }), 7));

describe("ficheiros de mensagens à espera do toque no template", () => {
  it("estão em uso", async () => {
    expect(await usage([row()])).toEqual({ kind: "waiting", id: 1 });
  });

  it("ficam livres quando a mensagem já saiu ou expirou", async () => {
    expect(await usage([row({ status: "replied" })])).toBeNull();
    expect(await usage([row({ expires_at: "2020-01-01T00:00:00.000Z" })])).toBeNull();
  });

  it("não contam os de outra organização", async () => {
    expect(await usage([row({ org_id: 8 })])).toBeNull();
  });

  it("procura para lá das primeiras 1000 mensagens", async () => {
    const others = Array.from({ length: 1000 }, (_, i) => row({ id: i + 1, payload: {} }));
    expect(await usage([...others, row({ id: 1001 })])).toEqual({ kind: "waiting", id: 1001 });
  });
});
