// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

/* #361: a migração dos serviços e custos, numa base PostgreSQL em memória. */
const migration = (name) => readFileSync(resolve(`supabase/migrations/${name}.sql`), "utf8");
const sql = migration("20261230120000_platform_services");
const freePlanSql = migration("20261230130000_platform_service_free_plan");
const USER = "11111111-1111-1111-1111-111111111111";
let db;

const setCost = async (amount, { service = 1, month = "2026-12-01", source = "invoice", note = null } = {}) =>
  (
    await db.query(
      "select set_platform_service_cost($1, $2, $3, $4, null, null, $5, $6) as row",
      [service, month, amount, source, note, USER],
    )
  ).rows[0].row;
const rows = async (query) => (await db.query(query)).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role bypassrls;
  `);
  /* Duas vezes: a migração tem de poder repetir-se. */
  await db.exec(sql);
  await db.exec(sql);
  await db.exec(freePlanSql);
  await db.exec(freePlanSql);
}, 30000);
beforeEach(() =>
  db.exec("reset role; truncate platform_service_cost, platform_service_cost_change"),
);
afterAll(() => db?.close());

it("traz os 12 serviços uma só vez, sem planos nem valores", async () => {
  const services = await rows("select name, plan_name, is_active from platform_service");
  expect(services).toHaveLength(12);
  expect(services.every((service) => service.plan_name === null)).toBe(true);
  expect(services.filter((service) => !service.is_active).map((s) => s.name)).toEqual(["Stripe"]);
  expect(await rows("select 1 from platform_service_cost")).toHaveLength(0);
});

it("Supabase, Vercel e GitHub ficam gratuitos desde dezembro de 2026 (#362)", async () => {
  expect(
    await rows("select name, free_from::text, paid_from from platform_service where free_from is not null order by id"),
  ).toEqual(["Supabase", "Vercel", "GitHub"].map((name) => ({ name, free_from: "2026-12-01", paid_from: null })));
});

it("repetir a migração não volta a marcar um serviço já editado", async () => {
  await db.query("update platform_service set free_from = null, updated_by = $1 where name = 'GitHub'", [USER]);
  await db.exec(freePlanSql);
  expect(await rows("select free_from from platform_service where name = 'GitHub'")).toEqual([{ free_from: null }]);
});

it("recusa períodos gratuitos sem sentido", async () => {
  const period = (from, paid) =>
    db.query("update platform_service set free_from = $1, paid_from = $2 where id = 3", [from, paid]);
  await expect(period("2026-12-15", null)).rejects.toThrow(/free_period/);
  await expect(period(null, "2026-12-01")).rejects.toThrow(/free_period/);
  await expect(period("2026-12-01", "2026-12-01")).rejects.toThrow(/free_period/);
  await period("2026-10-01", "2026-12-01");
});

it("não deixa dois serviços com o mesmo nome", async () => {
  await expect(
    db.query("insert into platform_service (name) values (' supabase ')"),
  ).rejects.toThrow(/platform_service_name_key/);
});

it("guarda um só valor por serviço e por mês, com o registo do que mudou", async () => {
  await setCost(2500);
  const row = await setCost(3000, { note: "corrigido" });
  expect(row).toMatchObject({ amount_cents: 3000, note: "corrigido", updated_by: USER });
  expect(await rows("select 1 from platform_service_cost")).toHaveLength(1);

  const changes = await rows(
    "select old_value, new_value, changed_by from platform_service_cost_change order by id",
  );
  expect(changes).toHaveLength(2);
  expect(changes[0].old_value).toBeNull();
  expect(changes[1].old_value.amount_cents).toBe(2500);
  expect(changes[1].new_value.amount_cents).toBe(3000);
  expect(changes[1].changed_by).toBe(USER);
});

it("gravar o mesmo valor não cria registo", async () => {
  await setCost(2500);
  await setCost(2500);
  expect(await rows("select 1 from platform_service_cost_change")).toHaveLength(1);
});

it("retirar o valor deixa o mês por registar, mas o registo fica", async () => {
  await setCost(2500);
  expect(await setCost(null)).toBeNull();
  expect(await rows("select 1 from platform_service_cost")).toHaveLength(0);
  const [last] = await rows(
    "select old_value, new_value from platform_service_cost_change order by id desc limit 1",
  );
  expect(last.old_value.amount_cents).toBe(2500);
  expect(last.new_value).toBeNull();
});

it("0 € é um valor, diferente de por registar", async () => {
  expect(await setCost(0)).toMatchObject({ amount_cents: 0 });
});

it("um serviço com custos, ou que já os teve, não se apaga", async () => {
  await setCost(2500);
  await expect(db.query("delete from platform_service where id = 1")).rejects.toThrow(/foreign key/);
  await setCost(null);
  await expect(db.query("delete from platform_service where id = 1")).rejects.toThrow(/foreign key/);
});

it("recusa valores inválidos e serviços que não existem, sem deixar registo", async () => {
  await expect(setCost(-1)).rejects.toThrow(/amount_cents/);
  await expect(setCost(100, { source: "api" })).rejects.toThrow(/source/);
  await expect(setCost(100, { month: "2026-12-15" })).rejects.toThrow(/month/);
  await expect(setCost(100, { service: 999 })).rejects.toThrow(/SERVICE_NOT_FOUND/);
  await expect(
    db.query(`insert into platform_service_cost (service_id, month, amount_cents, source, original_amount_cents)
              values (1, '2026-12-01', 100, 'invoice', 100)`),
  ).rejects.toThrow(/original_pair/);
  expect(await rows("select 1 from platform_service_cost_change")).toHaveLength(0);
});

it("só o servidor lê e grava", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    for (const table of ["platform_service", "platform_service_cost", "platform_service_cost_change"]) {
      await expect(db.query(`select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(setCost(100)).rejects.toThrow(/permission denied/);
    await db.exec("reset role");
  }
  await db.exec("set role service_role");
  expect(await setCost(100)).toMatchObject({ amount_cents: 100 });
  await db.exec("reset role");
});
