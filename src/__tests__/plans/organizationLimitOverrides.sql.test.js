// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

/*
 * #330: a migração dos limites próprios, numa base PostgreSQL em memória. As
 * contas da Equipa contam-se na base de dados, por isso o limite próprio tem
 * de valer também em add_org_member_with_limits.
 */
const sql = readFileSync(
  resolve("supabase/migrations/20261228120000_organization_limit_overrides.sql"),
  "utf8",
);
const USER = (n) => `00000000-0000-0000-0000-00000000000${n}`;
let db;

const addMember = (n) =>
  db.query("select (public.add_org_member_with_limits(1, $1, 1)).id", [USER(n)]);
const setOrg = (patch) => db.exec(`update organization set ${patch} where id = 1`);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated;
    create role anon;
    create role service_role bypassrls;
    create table plan (id integer primary key, max_users integer, max_team_members integer);
    insert into plan values (1, 100, 2);
    create table organization (
      id integer primary key, plan_id integer, max_users_override integer
    );
    insert into organization values (1, 1, null);
    create table user_type (id bigint primary key, is_system boolean, organization_id integer);
    insert into user_type values (1, true, null);
    create table organization_member (
      id bigint generated always as identity, organization_id integer,
      auth_user_id uuid, user_type_id bigint, invited_by uuid
    );
    create function org_seat_count(p integer) returns integer language sql stable as
      $$ select count(*)::integer from organization_member where organization_id = p $$;
  `);
  /* Duas vezes: a migração tem de poder repetir-se. */
  await db.exec(sql);
  await db.exec(sql);
}, 30000);

beforeEach(async () => {
  await db.exec("truncate organization_member");
  await setOrg("max_team_members_override = null, max_users_override = null");
});

afterAll(async () => {
  await db?.close();
});

describe("limites próprios na base de dados (#330)", () => {
  it("sem limite próprio, a Equipa fica pelo limite do plano", async () => {
    await addMember(1);
    await addMember(2);
    await expect(addMember(3)).rejects.toThrow("Team limit reached");
  });

  it("um limite próprio mais alto deixa entrar mais contas", async () => {
    await setOrg("max_team_members_override = 3");
    await addMember(1);
    await addMember(2);
    await addMember(3);
    await expect(addMember(4)).rejects.toThrow("Team limit reached");
  });

  it("um limite próprio mais baixo também vale", async () => {
    await setOrg("max_team_members_override = 1");
    await addMember(1);
    await expect(addMember(2)).rejects.toThrow("Team limit reached");
  });

  it("o limite próprio de utilizadores continua a valer", async () => {
    await setOrg("max_team_members_override = 5, max_users_override = 1");
    await addMember(1);
    await expect(addMember(2)).rejects.toThrow("User limit reached");
  });

  it.each([
    "max_team_members_override",
    "max_assistants_override",
    "max_automations_override",
    "max_daily_messages_per_channel_override",
    "max_collaborator_weekly_messages_override",
  ])("%s não aceita zero", async (column) => {
    await expect(setOrg(`${column} = 0`)).rejects.toThrow("check constraint");
  });

  it("só a service role chama a função", async () => {
    const { rows } = await db.query(`
      select r, has_function_privilege(r, 'public.add_org_member_with_limits(integer, uuid, bigint, uuid)', 'execute') as ok
      from unnest(array['anon', 'authenticated', 'service_role']) r`);
    expect(Object.fromEntries(rows.map((row) => [row.r, row.ok]))).toEqual({
      anon: false,
      authenticated: false,
      service_role: true,
    });
  });
});
