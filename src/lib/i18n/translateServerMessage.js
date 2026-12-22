import { SERVER_MESSAGES } from "./serverMessages";

const PLACEHOLDER = /\{(\w+)\}/g;
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exact = new Map();
const patterns = [];

for (const entry of SERVER_MESSAGES) {
  for (const phrase of entry.from) {
    const names = [...phrase.matchAll(PLACEHOLDER)].map((match) => match[1]);

    if (names.length === 0) {
      if (!exact.has(phrase)) exact.set(phrase, entry);
      continue;
    }

    /* split com grupo devolve os nomes nas posições ímpares. */
    const source = phrase
      .split(PLACEHOLDER)
      .map((part, index) => (index % 2 ? "(.+?)" : escapeRegExp(part)))
      .join("");

    patterns.push({ entry, names, regex: new RegExp(`^${source}$`, "s") });
  }
}

function findMessage(text, locale) {
  const found = exact.get(text);
  if (found) return { entry: found, values: {} };

  for (const { entry, names, regex } of patterns) {
    if (entry.general && locale === "en") continue;

    const match = regex.exec(text);
    if (match) {
      return {
        entry,
        values: Object.fromEntries(
          names.map((name, index) => [name, match[index + 1]]),
        ),
      };
    }
  }

  return null;
}

/** Se o catálogo conhece esta frase do servidor. */
export function isKnownServerMessage(text) {
  return Boolean(findMessage(String(text ?? "").trim()));
}

/**
 * Frase do servidor na língua do ecrã. Um texto que não está no catálogo
 * (já traduzido, ou vindo de fora, como um motivo da Meta) volta igual.
 */
export function translateServerMessage(text, locale) {
  if (typeof text !== "string") return text;

  const found = findMessage(text.trim(), locale);
  if (!found) return text;

  const { entry, values } = found;
  const template = locale === "en" ? entry.en : entry.pt;

  return template.replace(PLACEHOLDER, (_, name) =>
    entry.translate?.includes(name)
      ? translateServerMessage(values[name], locale)
      : values[name],
  );
}
