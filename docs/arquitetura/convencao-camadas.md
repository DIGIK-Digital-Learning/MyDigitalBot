# Convenção de camadas

Define **onde fica cada ficheiro** e o que cada camada pode e não pode fazer.
A conformidade não se descreve aqui, mede-se: `npm run check:camadas`.

Origem: nota «Convenção de Camadas» da vault Obsidian (agosto de 2026),
trazida para o repositório em dezembro de 2026 para viver junto do código.

## Frontend — estrutura de uma camada

```txt
src/app/[locale]/(app)/<camada>/
├─ page.js|jsx            só composição da interface
├─ components/            JSX apresentacional
├─ hooks/<x>.hooks.js     estado, efeitos e ações
├─ lib/
│  ├─ <x>.api.js          chamadas HTTP
│  ├─ <x>.constants.js    valores fixos
│  └─ <x>.helpers.js      funções puras
└─ <x>.module.css
```

Sub-rotas (`broadcast/scheduled`, `settings/team`, …) repetem a mesma
estrutura dentro da sua pasta. Usam `lib/`, nunca `helpers/`.

| Parte | Não deve |
| --- | --- |
| `page` | fazer fetch, conter regras de negócio, conter JSX detalhado de tabelas ou modais |
| `components/` | fazer fetch, conter regras de negócio |
| `hooks/` | renderizar JSX, conhecer classes de CSS, construir URLs |
| `lib/` | conhecer React, JSX ou CSS |

### Quando a estrutura se aplica

```txt
Faz fetches próprios?                    precisa de hooks/ e lib/<x>.api.js
Tem mais do que um bloco de UI distinto? precisa de components/
Tem valores fixos ou transformações?     precisa de lib/
Passa das 200 linhas?                    precisa das três
```

Se a resposta é "não" a todas, não se criam pastas: organizar é separar o que
está misturado.

### Limiares de tamanho

```txt
page             200 linhas
hook             400 linhas   acima disto, dividir por assunto (como broadcast/hooks/)
componente       300 linhas
service · repo   400 linhas
```

Não são limites rígidos: são o ponto em que vale a pena perguntar o que o
ficheiro está a fazer a mais.

### Páginas com vários hooks

Quando o estado de uma página se divide por assunto (lista, edição,
exportar…), um hook `use<X>Hub` / `use<X>Dashboard` junta-os e a `page` só
chama esse. Se um hook tem de limpar o estado de outro (ex.: recarregar o
assistente fecha a edição da coleção), o estado a limpar fica num hook à
parte que devolve uma função `reset` estável (`useCallback`), passada ao
outro. Ver `assistants/hooks/useAssistantsHub.js`.

Ícones e classes de CSS não vão para `lib/`: um mapa de ícones fica em
`components/` (ex.: `automations/components/triggerIcons.js`) e a classe
que uma exportação precisa chega ao hook por argumento.

Testes de página: antes de dividir uma página, escreve-se um teste do ecrã
que passe na versão antiga; o mesmo teste tem de passar na nova.

Ao trocar um `fetch` dentro de um componente por uma função de
`lib/<x>.api.js`, ver se o componente já tem uma função local com o mesmo
nome (ex.: `createTag`). Se tiver, a local esconde a importada e chama-se a
si própria sem fim («Maximum call stack size exceeded»). Importa-se com
outro nome: `import { createTag as createTagRequest } from "../lib/users.api"`.

Ações que partilham o mesmo `busy` e o mesmo aviso de erro passam por um
`run(action)` no hook, em vez de repetirem o `try/catch/finally` em cada
uma (ex.: `platform-admin/hooks/usePlatformAdmin.js`).

Uma página muito grande divide-se por assunto, com um hook por assunto e um
que os junta e calcula o que depende de vários (ex.: `broadcast/hooks/`:
destinatários, sequência, conteúdo, anexos, links e agendamento, juntos no
`useBroadcast`). O hook das ações recebe os outros por argumento.

Alguns testes leem o código-fonte com `readFileSync` (procuram `<RowAction`
ou `useRefreshOnReturn(` numa página). Ao mover esse código, o teste passa a
apontar para o ficheiro novo; a asserção não muda.

Uma área que esteja a ser mexida noutro ramo fica para depois, mesmo que
precise de arrumação: movê-la cria conflitos no trabalho dos outros (ex.:
o Chatbox dos assistentes e o Plano da loja online, na Fase 3).

### O browser não fala com a base de dados nem com o backend

- Os dados de domínio chegam sempre por
  `lib/<x>.api.js → api/*/route.js → service → repo`.
- Um ficheiro `"use client"` **nunca** importa `@/lib/repos` nem
  `@/lib/services`. A regra ESLint `camadas/no-backend-in-client` falha se isso
  acontecer.
- Exceções ao cliente Supabase do browser, e só estas: autenticação e
  organização (`AuthContext`, `useOrganization`, `(auth)/*`) e uploads para o
  Storage feitos antes de existir registo na BD. O envio pode viver em
  `lib/<x>.storage.js` desde que receba o cliente por argumento (ex.:
  `assistants/lib/assistants.storage.js`). Cada exceção fica listada em
  `tools/check-camadas.mjs`, com o motivo.

Server components, server actions (`"use server"`) e `layout.js` correm no
servidor e **podem** chamar services.

## Código partilhado — `src/lib/<domínio>/`

Código **puro** de domínio que o browser e o servidor precisam (constantes,
validações, formatações) vive em `src/lib/<domínio>/`, fora de `repos` e
`services`. Exemplos: `lib/questions/verdicts.js`, `lib/plans/limitRules.js`,
`lib/billing/vat.js`, `lib/whatsapp/question.js`.

Não lê variáveis de ambiente, não importa clientes Supabase nem OpenAI.

## Backend — cadeia de responsabilidade

```txt
route   → autenticação (guards), validação e conversão para HTTP
service → regras de negócio
repo    → acesso à base de dados
```

| Camada | Regras |
| --- | --- |
| `app/api/*/route.js` | lê e valida parâmetros, chama os guards, chama o service, converte erros em respostas |
| `lib/services/<domínio>/` | regras de negócio; **lança** erros, não devolve `NextResponse` |
| `lib/repos/<domínio>/` | apenas queries; sem `NextResponse`, sem traduções, sem regras de negócio |

- Uma route nunca importa um repo. Se não há regra de negócio, o service é
  uma linha — e essa linha é o que permite acrescentar a regra seguinte sem
  mexer na route.
- Uma route também não escreve queries, nem com o cliente que o guard devolve
  (`orgAuth.admin`, `getSessionReadClient(orgAuth)`): esse cliente segue para o
  repo, como primeiro argumento.
- Um repo nunca importa um service.
- Erros: o service lança, a route traduz para HTTP.
- Cliente Supabase: quem chama decide. Funções de repo que correm com a
  sessão do utilizador recebem o cliente como primeiro argumento (`sb`); as
  restantes usam a service role do próprio módulo.

### Erros: o service lança, a route traduz

Os services importam de `lib/http/httpErrors.js` (módulo puro, sem Next nem
Supabase):

| Função | Resposta que a route dá |
| --- | --- |
| `throwHttpError(mensagem, status)` | `{ error: mensagem }` com esse status |
| `throwHttpResponse(corpo, status)` | o corpo tal como está, para quando o ecrã precisa de mais do que a mensagem (`limitReachedBody`, `planExpiredBody`, `channelBlock`) |

- A route normal termina em `handleApiError(error, "mensagem genérica")`, que
  traduz os dois casos.
- O `handleApiError` esconde a mensagem dos erros 5xx. Se o ecrã precisa dela
  (ex.: o 502 de `broadcast/suggest`), a route trata a recusa antes, com
  `isHttpRefusal(error)`.
- Uma route com `catch` próprio (crons, webhooks, rotas públicas) só traduz
  as recusas do service com `isHttpRefusal(error)`. Outros erros podem
  trazer `status` (um `BroadcastError`, uma resposta da Bird) e não devem
  mudar de resposta por isso.
- Validação da **forma** do pedido (campo em falta, tipo errado) fica na
  route. Regras (plano, estado, pertença) ficam no service. Quando uma regra
  tem de responder antes das validações, para manter a ordem das respostas,
  o service exporta um `assert…` que a route chama nesse ponto (ex.:
  `assertScheduledBroadcastIsMutable`).

### Webhooks

Os dois webhooks do bot (`api/messagebird` e `api/teams/messages`) seguem a
mesma forma:

- a **route** confirma de quem vem o pedido (assinatura do Bird, token da
  Microsoft), responde e entrega o evento ao service;
- a **leitura do evento** é código puro: `lib/whatsapp/birdEvent.js` e
  `lib/teams/activity.js`;
- `services/whatsapp/webhook/handleWhatsappEvent.js` e
  `services/teams/webhook/userMessage.js` têm a ordem dos passos (plano,
  mensagens em espera, troca de assistente, pergunta, limite semanal,
  assistente). O primeiro passo que trata a mensagem termina ali. **A ordem é
  regra de negócio**: não se muda numa arrumação;
- cada passo com código próprio fica no seu ficheiro da mesma pasta.

Os testes de `src/__tests__/webhooks/` gravam tudo o que cada cenário faz,
por ordem (base de dados, envios, logs). Se um falhar numa reorganização, o
erro está no código: não se corre `vitest -u` para o calar. Só se regrava
quando o comportamento muda de propósito, e lendo as diferenças.

### Crons

A route do cron confirma o `CRON_SECRET`, lê os parâmetros (`limit`, …) e
responde. O trabalho vive num service `…Job.js` que devolve o resumo da
execução. Os URLs dos crons não mudam: estão no `vercel.json`.

### Âmbito das queries

Um repo com service role ignora as políticas RLS, por isso a query tem de
filtrar pela organização (`organization_id`, ou `org_id` em `tracked_link` e
`tags`). Quando a tabela não tem essa coluna, o âmbito é do chamador e o
motivo fica escrito no topo do ficheiro.

## Nomes

```txt
<camada>.helpers.js       funções puras da camada
<camada>.constants.js     valores fixos
<camada>.api.js           chamadas HTTP do frontend
<camada>.hooks.js         hook principal (ou use<Assunto>.js, um por assunto)
<domínio>.service.js      regras de negócio
<domínio>.repo.js         acesso a dados
index.js                  barrel, quando a pasta tem vários ficheiros
```

## Testes

Ficam em `src/__tests__/<domínio>/`, fora da camada:

```txt
<domínio>.helpers.test.js         funções puras de lib/
<domínio>.api.test.js             camada api do frontend, com fetch simulado
<domínio>.routes.test.js          routes, com os services simulados
<domínio>.service.test.js         regras de negócio, com os repos simulados
<Componente>.test.jsx             componentes com interação
```

Ao mover um ficheiro, atualizar também os `vi.mock("...")` que apontam para
ele. Um mock com caminho antigo **não dá erro**: o teste continua verde sem
estar a simular nada. O `check:camadas` apanha estes casos.

Quando um teste simula `@/lib/auth/guards`, deve manter o `handleApiError`
verdadeiro (`handleApiError: (await importOriginal()).handleApiError`). Um
`handleApiError` falso esconde as recusas que os services lançam.

## Verificação

Depois de mover ou dividir ficheiros:

```txt
npm run check:camadas                              convenção (ver abaixo)
npx eslint src                                     inclui camadas/no-backend-in-client e no-undef
npm run test:run
npm run build
```

O `check:camadas` tem dois tipos de regra:

- **zero** — browser a importar backend; `vi.mock` com caminho inexistente;
  imports para ficheiros que não existem. Têm de dar sempre zero.
- **ratchet** — frontend a usar o cliente Supabase; `fetch(` fora de
  `*.api.js`; routes a importar repos; routes e services com queries escritas
  lá dentro (`.from("…")`, `.rpc("…")`); repos a importar services. O número
  só pode descer. O máximo está
  em `tools/check-camadas.baseline.json`; quando uma reorganização o baixa,
  correr `npm run check:camadas -- --update-baseline` e fazer commit do
  ficheiro, para a melhoria ficar guardada.

`npm run check:camadas -- --list` mostra os ficheiros de cada regra.
