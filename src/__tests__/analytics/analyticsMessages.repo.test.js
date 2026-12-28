import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Que mensagens entram nas taxas de leitura e de falha (#339). A base de dados
 * é uma lista em memória que aplica os mesmos filtros que o repo pede.
 */
const db = vi.hoisted(() => ({ tables: {} }));

function fakeQuery(table) {
  let rows = db.tables[table] ?? [];
  const keep = (test) => {
    rows = rows.filter(test);
    return query;
  };
  const query = {
    select: () => query,
    order: () => query,
    eq: (key, value) => keep((row) => row[key] === value),
    in: (key, values) => keep((row) => values.includes(row[key])),
    is: (key, value) => keep((row) => (row[key] ?? null) === value),
    not: (key, _operator, value) => keep((row) => (row[key] ?? null) !== value),
    gte: (key, value) => keep((row) => row[key] >= value),
    or: (filter) => {
      const [, ids] = filter.match(
        /^thread_id\.is\.null,thread_id\.not\.in\.\(([\d,]+)\)$/,
      );
      const excluded = ids.split(",").map(Number);
      return keep(
        (row) => row.thread_id == null || !excluded.includes(row.thread_id),
      );
    },
    range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }),
    then: (resolve) => resolve({ data: rows, count: rows.length, error: null }),
  };
  return query;
}

vi.mock("@/lib/db/readAccess", () => ({
  getScopedReadClient: () => ({ from: fakeQuery }),
  getRepositoryReadClient: () => ({ from: fakeQuery }),
}));

import { metricRates } from "@/app/[locale]/(app)/analytics/lib/analytics.metrics";
import { getMessageMetrics } from "@/lib/repos/analytics/analyticsMessages.repo";

const AT = "2026-12-20T10:00:00Z";
const message = (overrides = {}) => ({
  organization_id: 7,
  channel: "teams",
  role: "assistant",
  user_id: 1,
  thread_id: 10,
  created_at: AT,
  ...overrides,
});

const rates = (messages) =>
  metricRates({
    users: {},
    messages,
    trackedLinks: {},
    automations: {},
    scheduledBroadcasts: {},
  });

beforeEach(() => {
  db.tables = {
    assistant: [
      { id: 3, organization_id: 7 },
      { id: 4, organization_id: 8 },
    ],
    thread: [
      { id: 10, assistant_id: 3, scope: "user" },
      { id: 20, assistant_id: 3, scope: "group" },
    ],
    message: [
      message({ read_at: AT }),
      message({ thread_id: null }),
      message({ channel: "whatsapp", role: "system" }),
      message({ failed_at: AT }),
    ],
  };
});

describe("getMessageMetrics", () => {
  it("conta as enviadas, as lidas e as falhadas", async () => {
    const result = await getMessageMetrics(7, null);

    expect(result).toMatchObject({ total: 4, sent: 3, read: 1, failed: 1 });
    expect(result).not.toHaveProperty("delivered");
    expect(rates(result)).toMatchObject({ readRate: 33, failedMessageRate: 25 });
  });

  it("uma mensagem escrita por um colaborador não altera as taxas", async () => {
    const before = rates(await getMessageMetrics(7, null));
    db.tables.message.push(message({ role: "user" }), message({ role: "user" }));
    const after = await getMessageMetrics(7, null);

    expect(after.total).toBe(6);
    expect(rates(after)).toEqual(before);
  });

  it("deixa de fora os grupos do Teams: envios e respostas do bot", async () => {
    const before = await getMessageMetrics(7, null);
    db.tables.message.push(
      message({ user_id: null, thread_id: 20 }),
      message({ user_id: null, thread_id: null }),
      message({ user_id: 1, thread_id: 20, read_at: AT }),
      message({ user_id: 1, thread_id: 20, failed_at: AT }),
    );
    const after = await getMessageMetrics(7, null);

    expect(after).toMatchObject({
      sent: before.sent,
      read: before.read,
      failed: before.failed,
    });
    expect(after.teams).toBe(before.teams + 4);
  });

  it("uma falhada marcada como lida conta só como falhada", async () => {
    db.tables.message = [message({ failed_at: AT, read_at: AT })];

    expect(await getMessageMetrics(7, null)).toMatchObject({
      sent: 0,
      read: 0,
      failed: 1,
    });
  });

  it("respeita o período", async () => {
    db.tables.message.push(message({ created_at: "2026-01-01T10:00:00Z" }));

    expect((await getMessageMetrics(7, "2026-12-01T00:00:00Z")).sent).toBe(3);
  });

  it("sem envios nem assistentes, as taxas são 0", async () => {
    db.tables = {};
    const result = await getMessageMetrics(7, null);

    expect(rates(result)).toMatchObject({ readRate: 0, failedMessageRate: 0 });
  });
});
