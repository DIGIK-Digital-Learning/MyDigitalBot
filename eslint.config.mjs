import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

/**
 * Convenção de camadas (docs/arquitetura/convencao-camadas.md).
 *
 * Um ficheiro "use client" vai para o browser. Repos e services só correm
 * no servidor (usam a service role, variáveis de ambiente secretas, etc.),
 * por isso um componente do browser nunca os importa: os dados chegam por
 * lib/<x>.api.js → route → service → repo.
 *
 * Código puro de domínio que o browser também precisa (constantes,
 * validações) vive em src/lib/<domínio>/, fora de repos e services.
 */
const BACKEND_MODULE = /^@\/lib\/(repos|services)(\/|$)/;

const camadas = {
  rules: {
    "no-backend-in-client": {
      meta: {
        type: "problem",
        messages: {
          backend:
            'Componente do browser ("use client") a importar "{{source}}". ' +
            "Repos e services só correm no servidor: usa lib/<x>.api.js, " +
            "ou move o código puro para src/lib/<domínio>/.",
        },
        schema: [],
      },
      create(context) {
        let isClient = false;

        function check(node, source) {
          if (isClient && typeof source === "string" && BACKEND_MODULE.test(source)) {
            context.report({ node, messageId: "backend", data: { source } });
          }
        }

        return {
          Program(program) {
            const first = program.body[0];
            isClient =
              first?.type === "ExpressionStatement" && first.directive === "use client";
          },
          ImportDeclaration: (node) => check(node, node.source.value),
          ExportNamedDeclaration: (node) => check(node, node.source?.value),
          ExportAllDeclaration: (node) => check(node, node.source.value),
          ImportExpression: (node) => check(node, node.source.value),
        };
      },
    },
  },
};

const eslintConfig = [
  ...compat.extends("next/core-web-vitals"),
  {
    files: ["src/**/*.{js,jsx,mjs}"],
    ignores: ["src/__tests__/**"],
    plugins: { camadas },
    rules: { "camadas/no-backend-in-client": "error" },
  },
  {
    /*
     * Um nome que deixou de existir (import removido ao mover código) passa
     * no build e só rebenta em execução. Com no-undef, o lint apanha-o.
     */
    files: ["src/**/*.{js,jsx,mjs}"],
    rules: { "no-undef": "error" },
  },
];

export default eslintConfig;
