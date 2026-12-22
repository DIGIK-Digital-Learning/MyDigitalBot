import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";

/*
 * Lê o código-fonte e devolve as frases escritas à mão, para os testes das
 * línguas (src/__tests__/i18n). Nas frases com partes variáveis, cada
 * `${...}` fica como `${}`.
 */

const SKIP_DIRS = new Set(["__tests__", "messages", "node_modules"]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : walk(full);
    return /\.jsx?$/.test(entry.name) && !/\.test\./.test(entry.name)
      ? [full]
      : [];
  });
}

export function sourceFiles(dir) {
  return walk(dir).map((file) => file.replaceAll("\\", "/"));
}

/* Os textos que uma expressão pode dar: "a", `a ${b}`, x ? "a" : "b", y || "a". */
function textsOf(node) {
  if (!node) return [];
  switch (node.type) {
    case "StringLiteral":
      return [node.value];
    case "TemplateLiteral":
      return [node.quasis.map((quasi) => quasi.value.cooked).join("${}")];
    case "ConditionalExpression":
      return [...textsOf(node.consequent), ...textsOf(node.alternate)];
    case "LogicalExpression":
      return [...textsOf(node.left), ...textsOf(node.right)];
    default:
      return [];
  }
}

const clean = (text) => text.replace(/\s+/g, " ").trim();

function visit(node, onNode) {
  if (!node || typeof node.type !== "string") return;
  if (onNode(node) === false) return;
  for (const key in node) {
    if (key === "loc" || key.endsWith("omments")) continue;
    const child = node[key];
    if (Array.isArray(child)) child.forEach((item) => visit(item, onNode));
    else if (child && typeof child === "object") visit(child, onNode);
  }
}

function readAst(file) {
  return parse(fs.readFileSync(file, "utf8"), {
    sourceType: "module",
    plugins: ["jsx"],
  }).program;
}

const isLog = (node) =>
  node.type === "CallExpression" && node.callee?.object?.name === "console";

const calleeName = (node) => node.callee.name || node.callee.property?.name || "";

const ERROR_FIELDS =
  /^(error|message|note|reason|warning|detail|lastError|last_error|errorMessage)$/;

/* Uma frase tem pelo menos duas palavras; o resto são códigos internos. */
const isPhrase = (text) => /[A-Za-zÀ-ú]{2,}\W+[A-Za-zÀ-ú$]/.test(text);

/* Frases de erro e aviso de um ficheiro: o que pode chegar ao ecrã. */
export function errorPhrases(file) {
  const found = [];
  const add = (node, line) =>
    textsOf(node)
      .map(clean)
      .filter(isPhrase)
      .forEach((text) => found.push({ text, where: `${file}:${line}` }));

  visit(readAst(file), (node) => {
    if (isLog(node)) return false;
    const line = node.loc?.start.line;

    if (node.type === "ObjectProperty") {
      if (ERROR_FIELDS.test(node.key.name || node.key.value || "")) {
        add(node.value, line);
      }
    } else if (node.type === "NewExpression") {
      if (/Error$/.test(node.callee.name || "")) {
        node.arguments.forEach((arg) => add(arg, line));
      }
    } else if (node.type === "CallExpression") {
      if (/error|fail|throw|refus|reject|badRequest/i.test(calleeName(node))) {
        node.arguments.forEach((arg) => add(arg, line));
      }
    }
  });

  return found;
}

const TEXT_ATTRIBUTES =
  /^(placeholder|title|alt|aria-label|aria-description|label|subtitle|description)$/;

/* Textos escritos diretamente no JSX (conteúdo e atributos que se leem). */
export function jsxTexts(file) {
  const found = [];
  const add = (texts, line) =>
    texts
      .map(clean)
      .filter((text) => /[A-Za-zÀ-ú]{3,}/.test(text.replaceAll("${}", "")))
      .forEach((text) => found.push({ text, where: `${file}:${line}` }));

  visit(readAst(file), (node) => {
    const line = node.loc?.start.line;

    if (node.type === "JSXText") add([node.value], line);
    if (node.type === "JSXElement" || node.type === "JSXFragment") {
      node.children
        .filter((child) => child.type === "JSXExpressionContainer")
        .forEach((child) => add(textsOf(child.expression), child.loc.start.line));
    }
    if (
      node.type === "JSXAttribute" &&
      TEXT_ATTRIBUTES.test(node.name.name || "")
    ) {
      const value =
        node.value?.type === "JSXExpressionContainer"
          ? node.value.expression
          : node.value;
      add(textsOf(value), line);
    }
  });

  return found;
}
