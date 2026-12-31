// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

/* Limite de 100 MB por organização, numa base PostgreSQL em memória. */
const sql = readFileSync(resolve("supabase/migrations/20261231120000_broadcast_media_space.sql"), "utf8");
const MB = 1024 * 1024;
const USER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const PATH = "broadcasts/7/1-a-foto.png";
let db;

/* Ficheiro já guardado, como o Storage o deixa. */
const stored = (name, mb, { bucket = "broadcast-media", owner = USER, age = "1 minute" } = {}) =>
  db.query(
    `insert into storage.objects (bucket_id, name, owner_id, metadata, created_at)
     values ($1, $2, $3, jsonb_build_object('size', $4::bigint), now() - $5::interval)`,
    [bucket, name, owner, mb * MB, age],
  );

/* Carregar pelo browser: papel authenticated, com o tamanho em contentLength. */
async function upload(name, bytes, bucket = "broadcast-media") {
  await db.exec("set role authenticated");
  try {
    await db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)", [
      bucket,
      name,
      bytes === null ? null : JSON.stringify({ contentLength: bytes }),
    ]);
    return true;
  } catch (error) {
    expect(error.message).toMatch(/row-level security/);
    return false;
  } finally {
    await db.exec("reset role");
  }
}
const releasable = async (path = PATH, user = USER, org = 7) =>
  (await db.query("select broadcast_media_releasable($1, $2, $3) as ok", [org, path, user])).rows[0].ok;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role bypassrls;
    create schema storage;
    create table storage.objects (
      id serial primary key, bucket_id text, name text, owner_id text,
      metadata jsonb, created_at timestamptz default now());
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    create table message (content text, created_at timestamp default now());
    create table scheduled_broadcast (organization_id int, payload jsonb);
    create table message_chain_step (payload jsonb);
    create table pending_outreach (org_id int, payload jsonb);
    -- Quem tem a sessão só pertence à organização 7.
    create function storage_org_owned_by_user(org_folder text) returns boolean
      language sql stable as $$ select org_folder = '7' $$;
    alter table storage.objects enable row level security;
    create policy may_upload on storage.objects for insert to authenticated with check (true);
    grant usage on schema storage to authenticated;
    grant insert on storage.objects to authenticated;
    grant usage on sequence storage.objects_id_seq to authenticated;
  `);
  /* Duas vezes: a migração tem de poder repetir-se. */
  await db.exec(sql);
  await db.exec(sql);
}, 30000);
beforeEach(() =>
  db.exec("truncate storage.objects, message, scheduled_broadcast, message_chain_step, pending_outreach"),
);
afterAll(() => db?.close());

describe("espaço usado", () => {
  it("conta as duas zonas da organização e mais nada", async () => {
    await stored("broadcasts/7/1-a.png", 10);
    await stored("broadcasts/7/1-b.png", 5, { bucket: "images" });
    await stored("broadcasts/70/1-c.png", 20);
    await stored("broadcasts/1-solto.mp4", 16);
    await stored("7/3/doc.pdf", 8, { bucket: "assistant-uploads" });

    const { rows } = await db.query("select * from broadcast_media_usage(7)");
    expect(rows).toEqual([{ used_bytes: 15 * MB, limit_bytes: 100 * MB }]);
  });
});

describe("limite ao carregar", () => {
  it("aceita até encher e recusa o que passa", async () => {
    await stored("broadcasts/7/1-a.mp4", 90);
    expect(await upload("broadcasts/7/2-b.png", 10 * MB + 1)).toBe(false);
    expect(await upload("broadcasts/7/2-b.png", 10 * MB)).toBe(true);
  });

  it("sem tamanho conhecido, só passa se houver espaço livre", async () => {
    await stored("broadcasts/7/1-a.mp4", 99);
    expect(await upload("broadcasts/7/2-b.png", null)).toBe(true);
    await db.exec("truncate storage.objects");
    await stored("broadcasts/7/1-a.mp4", 100);
    expect(await upload("broadcasts/7/2-b.png", null)).toBe(false);
  });

  it("a zona antiga também conta, e outra organização é recusada", async () => {
    await stored("broadcasts/7/1-a.mp4", 100);
    expect(await upload("broadcasts/7/2-b.png", 1, "images")).toBe(false);
    expect(await upload("broadcasts/8/2-b.png", 1)).toBe(false);
  });

  it("os documentos dos assistentes não são afetados", async () => {
    await stored("broadcasts/7/1-a.mp4", 100);
    expect(await upload("7/3/doc.pdf", 20 * MB, "assistant-uploads")).toBe(true);
  });

  it("eliminar liberta espaço logo", async () => {
    await stored("broadcasts/7/1-a.mp4", 100);
    expect(await upload("broadcasts/7/2-b.png", 1)).toBe(false);
    await db.exec("delete from storage.objects");
    expect(await upload("broadcasts/7/2-b.png", 1)).toBe(true);
  });

  it("quem tem sessão não consegue ler o espaço de ninguém", async () => {
    await db.exec("set role authenticated");
    try {
      await expect(db.query("select * from broadcast_media_usage(8)")).rejects.toThrow(/permission denied/);
      await expect(db.query("select broadcast_media_used_bytes(8)")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });
});

describe("libertar um ficheiro tirado da mensagem", () => {
  it("só quem o acabou de carregar, e na própria organização", async () => {
    await stored(PATH, 1);
    expect(await releasable()).toBe(true);
    expect(await releasable(PATH, OTHER)).toBe(false);
    expect(await releasable(PATH, USER, 8)).toBe(false);
    expect(await releasable("broadcasts/7/nao-existe.png")).toBe(false);
  });

  it("um ficheiro com mais de um dia fica", async () => {
    await stored(PATH, 1, { age: "25 hours" });
    expect(await releasable()).toBe(false);
  });

  it.each([
    ["enviada", "insert into message (content) values ($1)", `<img src="https://x/${PATH}">`],
    ["agendada", "insert into scheduled_broadcast values (7, $1)", JSON.stringify({ url: `https://x/${PATH}` })],
    ["de uma sequência", "insert into message_chain_step values ($1)", JSON.stringify({ url: PATH })],
    ["à espera de resposta", "insert into pending_outreach values (7, $1)", JSON.stringify({ url: PATH })],
  ])("não liberta se estiver numa mensagem %s", async (_name, insert, value) => {
    await stored(PATH, 1);
    await db.query(insert, [value]);
    expect(await releasable()).toBe(false);
  });
});
