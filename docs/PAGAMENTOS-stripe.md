# Pagamentos: ligar o Stripe à loja

Guia para quem liga o Stripe (Diogo). A loja já está feita do lado da app:
a página **Definições → Plano e pagamento**, os dados de faturação, o registo
das compras e a mudança de plano. Hoje o pagamento é **simulado**. Ligar o
Stripe é trocar só essa peça.

## Estado a 23/12 (branch `feature/stripe`)

Feito no código, com testes; **ainda não testado contra o Stripe** (faltam as
chaves de teste e o Stripe CLI):

- `src/lib/billing/stripeProvider.js`: o fornecedor `stripe` (Checkout em
  `mode: "subscription"`, `price_data` com o `amountCents` da loja).
- `src/app/api/billing/webhook/route.js`: valida a assinatura com o corpo em
  bruto e entrega o evento a `stripeWebhook.service.js`. A leitura dos eventos
  é código puro, em `src/lib/billing/stripeEvent.js`.
- `src/lib/services/billing/planSubscription.service.js`: troca de plano, fim
  da subscrição e renovações.
- `supabase/migrations/20261223120000_plan_subscription.sql`: **já corrida na
  produção pelo Leonardo (23/12). Não voltar a correr.**

Variáveis na Vercel: só em **Preview e só para a branch `feature/stripe`**.
A staging ainda não conhece o Stripe: com `PAYMENT_PROVIDER=stripe` lá, o
«Ativar plano» deixava de funcionar. Os links da Vercel pedem login, por isso
os avisos do Stripe podem não chegar: testar no computador com `stripe listen`.

Testes a fazer com uma organização de teste, antes do PR para a staging:
pagamento, pagamento falhado, troca de plano, cancelamento e renovação.

| Evento do Stripe | O que a loja faz |
|---|---|
| `checkout.session.completed` | confirma a compra **só se** `payment_status` for `paid`; senão espera |
| `checkout.session.async_payment_succeeded` | confirma a compra |
| `checkout.session.async_payment_failed`, `checkout.session.expired` | falha a compra |
| `invoice.paid` | grava o pagamento em `plan_payment` (o primeiro e cada renovação) |
| `invoice.payment_failed` | nada (o Stripe volta a tentar); fica no registo |
| `customer.subscription.deleted` | termina o plano, **se** a subscrição for a da compra em vigor |

Decisões tomadas nesta branch:

1. **Trocar de plano.** Cada compra abre uma subscrição nova. Depois de a
   compra nova ser confirmada, a loja cancela no Stripe a subscrição anterior
   (`endSupersededPurchases`). **Sem acerto do mês já pago** (por confirmar com
   a gestão). Se o cancelamento falhar, o webhook responde 500 e o aviso
   repetido tenta outra vez.
2. **Fim da subscrição.** A compra em vigor de uma organização é a de
   `plan_applied_at` mais recente sem `ended_at`. O fim de uma subscrição
   antiga (cancelada numa troca) não desliga o plano novo
   (`endPlanForSubscription`).
3. **Pagamento com confirmação posterior.** Ver a tabela. Recomenda-se abrir
   só com cartão.
4. **Renovações.** Uma linha em `plan_payment` por fatura do Stripe. Cobra-se
   sempre o valor da compra; se o valor pago for diferente, fica um aviso no
   registo.
5. **Falha a meio da confirmação.** `confirmPlanPurchase` marca a compra como
   paga, muda o plano e só então grava `plan_applied_at`. Um aviso repetido
   que encontre a compra paga sem `plan_applied_at` acaba o trabalho.

A configurar no painel do Stripe (modo de teste primeiro):

- o endpoint do webhook, com os seis eventos da tabela;
- em «Subscrições → gerir pagamentos falhados», **cancelar a subscrição**
  quando as tentativas acabarem (é isso que faz chegar o
  `customer.subscription.deleted`);
- os métodos de pagamento aceites.

### Fatura: Gestix

Decidido pelo Diogo a 23/12: a fatura sai pela **Gestix**, a mesma conta da
DIGIK Academy, e não pela Ifthenpay. A Gestix emite uma fatura-recibo por
cada pagamento do Stripe e pergunta à app os dados de faturação do comprador,
pelo email do pagamento:

```
GET /api/billing/gestix/buyer?email=<email do pagamento>
Authorization: Bearer <token>
```

O contrato é o mesmo do serviço da Academy (`GESTIX_API.md`, 04/12/2026):
`200` com `encontrado`, `nif`, `nif_valido_pt`, `nome`, `morada`,
`codigo_postal`, `localidade`, `pais`; `404 {"encontrado": false}`; `401`;
`400`; `500`. Acrescenta `regime_iva` (`pt_vat`, `eu_reverse_charge`,
`outside_eu`), `iva_taxa` (23 ou 0) e `nome_vies`. A app procura a compra
paga mais recente desse email (`plan_purchase.customer_email`) e devolve a
faturação **atual** da organização.

- O token não fica na app: na Vercel fica só o hash, em `GESTIX_TOKEN_HASH`
  (sha256 em hex). O token vai para as Preferences da Gestix, nunca por email
  nem chat. Sem `GESTIX_TOKEN_HASH`, a rota responde sempre `401`.
- Para a Gestix, um `404` faz a fatura sair como «Consumidor final». Qualquer
  outro erro deixa a fatura por emitir até se fazer «Retry».

**Por confirmar com a Gestix** (antes de abrir a loja):

1. A Gestix aceita **dois serviços** de dados de faturação na mesma conta (o
   da Academy e este), ou só um? Se só um: ou o serviço da Academy passa a
   perguntar a este quando não encontra o email, ou a Gestix separa por conta
   Stripe.
2. O MyDigitalBot vende pela **mesma conta Stripe** da Academy?
3. Faturas **sem IVA**: em `eu_reverse_charge` e `outside_eu` o Stripe cobra
   o valor sem IVA. A Gestix lê `regime_iva` e põe o motivo de isenção certo?
   (O código de isenção decide-o a contabilidade.)
4. **Renovações**: a Gestix fatura cada `invoice.paid` da subscrição, ou só o
   primeiro pagamento?

Para testar no computador:

```
stripe listen --forward-to localhost:3000/api/billing/webhook
```

com `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY` (chave **de teste**) e
`STRIPE_WEBHOOK_SECRET` (o segredo que o `stripe listen` mostra) no
`.env.local`. O `.env.local` aponta para a base de dados da produção: usar só
uma organização de teste.

## Como funciona hoje

1. O dono ou um Administrador abre `/settings/plan`, escolhe um plano
   (Starter, Growth ou Pro), preenche a faturação e carrega em **Ativar plano**.
2. `POST /api/billing/checkout` chama `startPlanPurchase`
   (`src/lib/services/billing/planPurchase.service.js`), que:
   - valida e grava a faturação em `organization_billing`;
   - cria uma compra em `plan_purchase` com `status = 'pending'`;
   - pede ao **fornecedor de pagamento** um link (`createCheckout`) e guarda o
     `provider_ref` que ele devolver;
   - devolve o link, e o browser vai para lá.
3. O fornecedor avisa a app do resultado, e a app chama:
   - `confirmPlanPurchase(ref)`: a compra passa a `paid` e a organização
     passa para o plano comprado (fica no histórico de atividade);
   - `failPlanPurchase(ref, { reason })`: a compra passa a `failed`; o plano
     não muda.
4. O cliente volta a `/settings/plan?purchase=<id>&result=success|canceled`.

Com o fornecedor **simulado**, o passo 3 é a página
`/settings/plan/test-payment` (botões «Pagar» e «Falhar»), que chama
`POST /api/billing/test-payment`. O simulado nunca funciona na produção da
Vercel (`VERCEL_ENV=production`).

`ref` é `{ purchaseId }` (id da compra na app) ou
`{ provider: "stripe", providerRef }` (id do pagamento no Stripe).
As duas funções podem ser chamadas **várias vezes** para o mesmo pagamento
sem fazer nada a dobrar (o Stripe repete os webhooks).

## O que falta fazer (Stripe)

### 1. O fornecedor `stripe`

Em `src/lib/billing/paymentProviders.js` há um registo `PROVIDERS`. Criar um
`stripeProvider` (por exemplo em `src/lib/billing/stripeProvider.js`) com:

```js
export const stripeProvider = {
  name: "stripe",
  async createCheckout({ purchase, plan, billing, taxTreatment, currency, amountCents, netCents, vatCents, vatRate, customerEmail, locale, successUrl, cancelUrl }) {
    // Criar uma sessão do Stripe Checkout (mode "subscription" ou "payment").
    // - o total a cobrar: `amountCents` (EUR, por mês; já com o IVA, se houver), com price_data inline;
    // - client_reference_id / metadata: purchase.id e purchase.organization_id;
    // - customer_email: customerEmail; locale: "pt" | "en";
    // - success_url: successUrl; cancel_url: cancelUrl.
    return { providerRef: session.id, redirectUrl: session.url };
  },
};
```

e acrescentá-lo a `PROVIDERS` (`stripe: stripeProvider`).

**Os preços estão na base de dados (decidido a 18/12).** Editam-se na
Administração → «Preços dos planos» (tabela `plan_price`, com histórico e
preços agendados). **Os preços são COM IVA (23%)** (decidido a 18/12): o site
mostra o valor com IVA e o valor sem IVA. A loja calcula o que se cobra
(`src/lib/billing/vat.js`): em Portugal, o preço com IVA; fora de Portugal, o
preço sem IVA. Passa ao `createCheckout` o total em `amountCents`, e a base,
o IVA e a taxa em `netCents`, `vatCents` e `vatRate` (para a fatura). O total
fica em `plan_purchase.amount_cents`: quem já é cliente mantém o preço que
pagou. **Não é preciso criar um Price no Stripe por plano:** usa
`price_data` (`unit_amount: amountCents`, `currency: "eur"`, `recurring:
{ interval: "month" }`) e `product_data` com o nome do plano. Assim, mudar um
preço na Administração não obriga a mexer no Stripe. Os planos à venda vêm de
`plan.is_purchasable = true`. Numa renovação, cobra-se o preço da compra
(`amount_cents`), não o preço em vigor; a atualização anual avisa-se antes.

### Países, IVA e moeda (decidido a 18/12)

Vende-se **só a empresas**, de **todos os países**, **só em euros**. A loja já
valida a faturação e decide o regime de IVA de cada compra
(`plan_purchase.tax_treatment`, também passado ao `createCheckout`):

| `taxTreatment` | Quando | Na fatura (confirmar com a contabilidade) |
|---|---|---|
| `pt_vat` | empresa em Portugal (NIF PT validado) | IVA português (23%) |
| `eu_reverse_charge` | empresa noutro país da UE, NIF europeu **confirmado no VIES** | sem IVA, autoliquidação |
| `outside_eu` | empresa fora da UE | sem IVA português |

- O NIF europeu fica guardado com o prefixo do país (ex.: `ESB12345678`; a
  Grécia é `EL`), e o nome que o VIES devolve em `organization_billing.vies_name`.
- `currency` é sempre `"EUR"`.
- No Stripe: `amountCents` já é o total certo para cada regime. Se quiseres
  que o Stripe mostre o IVA na fatura dele, usa em `pt_vat` uma Tax Rate de
  23% **inclusiva** (`inclusive: true`), para não somar o IVA duas vezes, e
  nenhuma nos outros casos. A fatura (Ifthenpay) usa `netCents` + `vatCents`. Não é preciso pedir outra vez a morada
  nem o NIF no Checkout: estão em `billing`.

### 2. O webhook

Criar `src/app/api/billing/webhook/route.js` (sem sessão, `runtime = "nodejs"`):

- validar a assinatura com `STRIPE_WEBHOOK_SECRET` (ler o corpo em bruto);
- `checkout.session.completed` (pago) →
  `confirmPlanPurchase({ provider: "stripe", providerRef: session.id })`;
- `checkout.session.expired` / pagamento falhado →
  `failPlanPurchase({ provider: "stripe", providerRef: session.id }, { reason })`;
- subscrição terminada (`customer.subscription.deleted`, ou a renovação falhou
  de vez) → `endPurchasedPlan(orgId, { reason })`: a organização volta a uma
  Demo já terminada (vê tudo, mas não cria nem envia).
  Para saber o `orgId`, guardar `organization_id` nos `metadata` da sessão e
  da subscrição.
- responder 200 depressa; um erro 5xx faz o Stripe repetir.

O `proxy.js` não toca em `/api`, por isso a rota recebe o pedido do Stripe sem sessão.

### 3. As variáveis na Vercel

| Variável | Valor |
|---|---|
| `GESTIX_TOKEN_HASH` | hash sha256 (hex) do token da Gestix; ver «Fatura: Gestix» |
| `PAYMENT_PROVIDER` | `stripe` (sem ela, a app usa o simulado; na produção recusa) |
| `STRIPE_SECRET_KEY` | chave secreta (Secret) |
| `STRIPE_WEBHOOK_SECRET` | segredo do webhook (Secret) |
| `NEXT_PUBLIC_STORE_ENABLED` | `true` para mostrar a página (deploy novo) |

Usar as chaves **de teste** do Stripe na staging e nas pré-visualizações.

### 4. Faturação (Ifthenpay)

Os dados para a fatura estão em `organization_billing` (nome, NIF, morada,
código postal, localidade, país) e uma cópia em `plan_purchase.billing` no
momento da compra. A emissão da fatura pode ficar no webhook, a seguir ao
`confirmPlanPurchase`.

## Como testar sem o Stripe

Na réplica local (ou numa pré-visualização) com
`NEXT_PUBLIC_STORE_ENABLED=true` e sem `PAYMENT_PROVIDER`:
Definições → Plano e pagamento → escolher plano → faturação → Ativar plano →
«Pagar» ou «Falhar».

## Ficheiros

- `supabase/migrations/20261219120000_plan_purchase.sql`: tabelas e `plan.is_purchasable`
- `src/lib/billing/paymentProviders.js`: os fornecedores (**aqui entra o Stripe**)
- `src/lib/services/billing/planPurchase.service.js`: `startPlanPurchase`, `confirmPlanPurchase`, `failPlanPurchase`, `endPurchasedPlan`
- `src/lib/repos/billing/billing.repo.js`: acesso às tabelas
- `src/lib/billing/billingProfile.js`: validação da faturação (NIF PT)
- `src/app/api/billing/*`: rotas (`checkout`, `test-payment`; falta `webhook`)
- `src/app/[locale]/(app)/settings/plan/*`: a página e o pagamento de teste
- `src/__tests__/billing/planPurchase.test.js`: testes
