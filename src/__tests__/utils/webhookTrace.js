import { vi } from "vitest";

/**
 * Regista, por ordem, tudo o que um webhook faz para fora: chamadas a repos e
 * services, pedidos HTTP e linhas de log. O teste compara a lista inteira com
 * a gravada, por isso uma chamada a mais, a menos, fora de ordem ou com outro
 * valor faz falhar o cenário.
 */
export function createTrace() {
  const entries = [];

  const clean = (value) => {
    if (value instanceof Error) return `Error: ${value.message}`;
    if (typeof value === "function") return "[função]";
    if (value === undefined) return undefined;

    return JSON.parse(
      JSON.stringify(value, (key, item) => {
        if (typeof item === "function") return "[função]";
        if (item instanceof Error) return `Error: ${item.message}`;
        return item === undefined ? "[undefined]" : item;
      }),
    );
  };

  const add = (name, args) => {
    entries.push(`${name} ${JSON.stringify(args.map(clean)).slice(1, -1)}`);
  };

  return {
    add,

    lines: () => [...entries],

    /* `answers[nome]` é o valor devolvido, um Error a lançar ou uma função. */
    follow(module, answers) {
      for (const [name, fn] of Object.entries(module)) {
        if (!vi.isMockFunction(fn)) continue;

        fn.mockImplementation(async (...args) => {
          add(name, args);

          const answer = answers[name];

          if (answer instanceof Error) throw answer;

          return typeof answer === "function" ? answer(...args) : answer;
        });
      }
    },

    followConsole() {
      for (const level of ["log", "warn", "error"]) {
        vi.spyOn(console, level).mockImplementation((...args) =>
          add(`console.${level}`, args),
        );
      }
    },

    reset() {
      entries.length = 0;
    },
  };
}
