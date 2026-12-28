#!/usr/bin/env node
/**
 * Verifica a convenção de camadas (docs/arquitetura/convencao-camadas.md).
 *
 * O build não sabe nada de camadas: um componente do browser a importar um
 * repo, ou uma route a saltar o service, compilam sem aviso. Este script
 * transforma as regras da convenção em números.
 *
 * Dois tipos de regra:
 * - ZERO: tem de dar sempre zero. Se falhar, o script termina com erro.
 * - RATCHET: o número só pode descer. O máximo permitido está em
 *   tools/check-camadas.baseline.json. Quando uma regra desce, o script
 *   avisa para baixar o máximo, para que a melhoria fique guardada.
 *
 * Uso:
 *   npm run check:camadas            verifica
 *   npm run check:camadas -- --list  mostra também os ficheiros de cada regra
 *   npm run check:camadas -- --update-baseline  grava os números atuais como máximo
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const BASELINE_FILE = join(ROOT, "tools", "check-camadas.baseline.json");

const args = new Set(process.argv.slice(2));
const LIST = args.has("--list");
const UPDATE = args.has("--update-baseline");

// ---------------------------------------------------------------------------
// Leitura dos ficheiros
// ---------------------------------------------------------------------------

const CODE_EXT = /\.(m?js|jsx)$/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (CODE_EXT.test(name)) out.push(full);
  }
  return out;
}

/** Caminho relativo ao repositório, sempre com "/" (também no Windows). */
const rel = (file) => relative(ROOT, file).split(sep).join("/");

const files = walk(SRC).map((file) => ({
  file,
  path: rel(file),
  code: readFileSync(file, "utf8"),
}));

/** Um ficheiro é do browser quando a primeira instrução é "use client". */
function isClient(code) {
  const firstStatement = code
    .replace(/^\uFEFF/, "")
    .replace(/^(\s*(\/\/[^\n]*|\/\*[\s\S]*?\*\/))*\s*/, "");
  return /^["']use client["']/.test(firstStatement);
}

/** Módulos importados (import estático, import dinâmico e require). */
function importsOf(code) {
  const found = [];
  const re =
    /(?:import\s[^"'`]*?from\s*|import\s*\(\s*|require\s*\(\s*|export\s[^"'`]*?from\s*|import\s*)["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(code))) found.push(m[1]);
  return found;
}

/**
 * Linhas onde começa uma query: .from("tabela") ou .rpc("função"). Buffer.from
 * e Array.from não contam, nem o que está em comentários.
 */
function queryLines(code) {
  const clean = code
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/^\s*\/\/.*$/gm, "");
  return [...clean.matchAll(/(?<!\b(?:Buffer|Array))\s*\.(?:from|rpc)\(\s*["'`]/g)].map(
    (match) => clean.slice(0, match.index + match[0].search(/\./)).split("\n").length,
  );
}

const isFrontend = (p) => p.startsWith("src/app/[locale]/");
const isAppArea = (p) => p.startsWith("src/app/[locale]/(app)/");
const isRoute = (p) => p.startsWith("src/app/api/") && /\/route\.js$/.test(p);
const isTest = (p) => p.startsWith("src/__tests__/");
const isBackendModule = (spec) => /^@\/lib\/(repos|services)(\/|$)/.test(spec);

// ---------------------------------------------------------------------------
// Regras
// ---------------------------------------------------------------------------

/**
 * Exceções escritas na convenção: autenticação/organização e uploads para o
 * Storage podem usar o cliente Supabase do browser. Cada exceção tem de
 * estar aqui, com o motivo, para não crescer em silêncio.
 */
const SUPABASE_CLIENT_EXCEPTIONS = new Map([
  // (preencher só com exceções aprovadas)
]);

const rules = [
  {
    id: "browser-importa-backend",
    kind: "zero",
    title: "Componentes do browser a importar repos ou services",
    why: "O código \"use client\" vai para o browser; repos e services só correm no servidor.",
    collect: () =>
      files
        .filter((f) => !isTest(f.path) && isClient(f.code))
        .flatMap((f) =>
          importsOf(f.code)
            .filter(isBackendModule)
            .map((spec) => `${f.path} → ${spec}`),
        ),
  },
  {
    id: "mocks-partidos",
    kind: "zero",
    title: "vi.mock com um caminho que não existe",
    why: "Um mock com caminho antigo não dá erro: o teste passa sem estar a simular nada.",
    collect: () =>
      files
        .filter((f) => isTest(f.path))
        .flatMap((f) => {
          const broken = [];
          const re = /vi\.(?:mock|doMock|unmock)\(\s*["']([^"']+)["']/g;
          let m;
          while ((m = re.exec(f.code))) {
            const spec = m[1];
            if (!spec.startsWith("@/") && !spec.startsWith(".")) continue;
            if (!resolveModule(spec, dirname(f.file))) {
              broken.push(`${f.path} → ${spec}`);
            }
          }
          return broken;
        }),
  },
  {
    id: "imports-partidos",
    kind: "zero",
    title: "Imports (relativos ou @/) para ficheiros que não existem",
    why: "Ao mover ficheiros, um import esquecido só rebenta no build ou em execução.",
    collect: () =>
      files.flatMap((f) =>
        importsOf(f.code)
          .filter((spec) => spec.startsWith("@/") || spec.startsWith("."))
          .filter((spec) => !resolveModule(spec, dirname(f.file)))
          .map((spec) => `${f.path} → ${spec}`),
      ),
  },
  {
    id: "frontend-fala-com-bd",
    kind: "ratchet",
    title: "Páginas da (app) a usar o cliente Supabase do browser",
    why: "Os dados de domínio chegam por lib/<x>.api.js → route → service → repo.",
    collect: () =>
      files
        .filter((f) => isAppArea(f.path) && !SUPABASE_CLIENT_EXCEPTIONS.has(f.path))
        .filter((f) => importsOf(f.code).some((s) => /utils\/supabase\/client$/.test(s)))
        .map((f) => f.path),
  },
  {
    id: "fetch-fora-da-api",
    kind: "ratchet",
    title: "fetch( fora de um ficheiro *.api.js no frontend",
    why: "As chamadas HTTP ficam em lib/<x>.api.js; hooks e componentes chamam essas funções.",
    collect: () =>
      files
        .filter((f) => isFrontend(f.path) && !/\.api\.js$/.test(f.path))
        .flatMap((f) =>
          f.code
            .split("\n")
            .map((line, i) => ({ line, i }))
            .filter(({ line }) => /(^|[^\w.])fetch\(/.test(line) && !/^\s*(\/\/|\*)/.test(line))
            .map(({ i }) => `${f.path}:${i + 1}`),
        ),
  },
  {
    id: "route-importa-repo",
    kind: "ratchet",
    title: "Routes a importar repos diretamente (saltam o service)",
    why: "route → service → repo: a route trata de HTTP, o service das regras, o repo das queries.",
    collect: () =>
      files
        .filter((f) => isRoute(f.path))
        .flatMap((f) =>
          importsOf(f.code)
            .filter((s) => /^@\/lib\/repos(\/|$)/.test(s))
            .map((spec) => `${f.path} → ${spec}`),
        ),
  },
  {
    id: "route-fala-com-bd",
    kind: "ratchet",
    title: "Routes com queries ou com o cliente da service role",
    why: "A query fica no repo. Escrita na route não importa nenhum repo e passava despercebida.",
    collect: () =>
      files
        .filter((f) => isRoute(f.path))
        .flatMap((f) => [
          ...importsOf(f.code)
            .filter((s) => /^@\/lib\/db\/admin$/.test(s))
            .map((spec) => `${f.path} → ${spec}`),
          ...queryLines(f.code).map((line) => `${f.path}:${line}`),
        ]),
  },
  {
    id: "service-faz-query",
    kind: "ratchet",
    title: "Services com queries escritas lá dentro (saltam o repo)",
    why: "O service aplica as regras; quem fala com a base de dados é o repo.",
    collect: () =>
      files
        .filter((f) => f.path.startsWith("src/lib/services/"))
        .flatMap((f) => queryLines(f.code).map((line) => `${f.path}:${line}`)),
  },
  {
    id: "repo-importa-service",
    kind: "ratchet",
    title: "Repos a importar services (a cadeia ao contrário)",
    why: "O repo só faz queries; quem combina dados e aplica regras é o service.",
    collect: () =>
      files
        .filter((f) => f.path.startsWith("src/lib/repos/"))
        .flatMap((f) =>
          importsOf(f.code)
            .filter((s) => /^@\/lib\/services(\/|$)/.test(s) || /\/services\//.test(s))
            .map((spec) => `${f.path} → ${spec}`),
        ),
  },
];

// ---------------------------------------------------------------------------
// Resolução de caminhos (igual à do Vite: alias @/ e extensões habituais)
// ---------------------------------------------------------------------------

function resolveModule(spec, fromDir) {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : resolve(fromDir, spec);
  const candidates = [
    base,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    join(base, "index.js"),
    join(base, "index.jsx"),
  ];
  return candidates.some((c) => existsSync(c) && statSync(c).isFile());
}

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

const baseline = existsSync(BASELINE_FILE)
  ? JSON.parse(readFileSync(BASELINE_FILE, "utf8"))
  : {};

let failed = false;
const current = {};

for (const rule of rules) {
  const items = rule.collect();
  const count = items.length;
  current[rule.id] = count;

  let status;
  if (rule.kind === "zero") {
    status = count === 0 ? "ok" : "FALHA";
    if (count) failed = true;
  } else {
    const max = baseline[rule.id];
    if (max === undefined) status = "sem máximo";
    else if (count > max) {
      status = `FALHA (máximo ${max})`;
      failed = true;
    } else if (count < max) status = `desceu de ${max} — correr com --update-baseline`;
    else status = "ok";
  }

  console.log(`${String(count).padStart(4)}  ${rule.title}  [${status}]`);
  if ((LIST || status.startsWith("FALHA")) && count) {
    console.log(`      ${rule.why}`);
    for (const item of items) console.log(`      - ${item}`);
  }
}

if (UPDATE) {
  const next = Object.fromEntries(
    rules.filter((r) => r.kind === "ratchet").map((r) => [r.id, current[r.id]]),
  );
  writeFileSync(BASELINE_FILE, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`\nMáximos gravados em ${rel(BASELINE_FILE)}.`);
}

if (failed) {
  console.error("\nA convenção de camadas não está a ser cumprida (ver acima).");
  process.exit(1);
}
