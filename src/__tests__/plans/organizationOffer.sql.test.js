// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

/* #332: a migração das propostas, numa base PostgreSQL em memória. */
const sql = readFileSync(
  resolve("supabase/migrations/20261228130000_organization_offer.sql"),
  "utf8",
);
let db;
const add = (org, status = "draft", dates = "null, null") =>
  db.query(`insert into organization_offer
    (organization_id, plan_id, name, amount_cents, status, sent_at, expires_at)
    values (${org}, 1, 'X', 100, '${status}', ${dates})`);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role bypassrls;
    create table plan (id integer primary key); insert into plan values (1);
    create table organization (id integer primary key); insert into organization values (1), (2);
  `);
  /* Duas vezes: a migração tem de poder repetir-se. */
  await db.exec(sql);
  await db.exec(sql);
}, 30000);
beforeEach(() => db.exec("truncate organization_offer"));
afterAll(() => db?.close());

it("só deixa uma proposta em aberto por organização", async () => {
  await add(1);
  await add(2);
  await expect(add(1, "sent", "now(), now()")).rejects.toThrow(/open_key/);
  await db.exec("update organization_offer set status = 'canceled' where organization_id = 1");
  await add(1);
});

it("uma enviada tem sempre prazo", async () => {
  await expect(add(1, "sent")).rejects.toThrow(/sent_has_expiry/);
});

it("os clientes não leem as propostas pela base de dados", async () => {
  await db.exec("set role authenticated");
  await expect(db.query("select * from organization_offer")).rejects.toThrow(/permission denied/);
  await db.exec("reset role");
});
