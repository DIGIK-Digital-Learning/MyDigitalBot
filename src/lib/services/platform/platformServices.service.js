import {
  deletePlatformService,
  insertPlatformService,
  listPlatformServices,
  listServiceCostChanges,
  listServiceCosts,
  setServiceCost,
  updatePlatformService,
} from "@/lib/repos/platform/platformServices.repo";
import { parseAmountToCents } from "@/lib/billing/amount";
import { throwHttpResponse } from "@/lib/http/httpErrors";
import {
  COST_SOURCES,
  MAX_COST_CENTS,
  MAX_MONTH_RANGE,
  currentMonth,
  isMonth,
  monthCount,
} from "@/lib/platform/serviceCosts";
import { creatorEmails } from "@/lib/services/broadcast/creatorEmails";

/*
 * Serviços e custos (#361), na Administração. Os valores entram à mão, por
 * mês, em euros sem IVA. Quem chama já confirmou que é a equipa DIGIK
 * (requirePlatformAdmin).
 */

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

function refuse(code, status = 400, extra = {}) {
  throwHttpResponse({ error: code, code, ...extra }, status);
}

/* Campo do ecrã → coluna e tamanho máximo (os mesmos da base de dados). */
const TEXT_FIELDS = {
  purpose: ["purpose", 200],
  planName: ["plan_name", 80],
  ownerName: ["owner_name", 80],
  panelUrl: ["panel_url", 300],
  notes: ["notes", 1000],
};

function cleanText(value, field, max) {
  if (value !== null && typeof value !== "string") refuse("INVALID_FIELD", 400, { field });
  const text = (value ?? "").trim();
  if (text.length > max) refuse("FIELD_TOO_LONG", 400, { field, limit: max });
  return text || null;
}

/* Só https: o link abre-se a partir da Administração. */
function cleanPanelUrl(text) {
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    /* Recusa em baixo. */
  }
  return refuse("INVALID_URL", 400, { field: "panelUrl" });
}

/*
 * O período gratuito vem inteiro: sem `freeFrom` não é gratuito, e sem
 * `paidFrom` ainda não passou a pago.
 */
function freePeriod({ freeFrom, paidFrom }, now) {
  const from = freeFrom || null;
  const paid = paidFrom || null;
  for (const [field, month] of [["freeFrom", from], ["paidFrom", paid]]) {
    if (month !== null && !isMonth(month)) refuse("INVALID_MONTH", 400, { field });
  }
  if (from && from > currentMonth(now)) refuse("MONTH_IN_FUTURE", 400, { field: "freeFrom" });
  if (paid && (!from || paid <= from)) refuse("INVALID_FREE_PERIOD", 400, { field: "paidFrom" });
  return { free_from: from && `${from}-01`, paid_from: paid && `${paid}-01` };
}

/* Só os campos que vieram no pedido: os outros ficam como estão. */
function serviceRow(input = {}, now = new Date()) {
  const row = {};
  if (input.name !== undefined) {
    row.name = cleanText(input.name, "name", 80);
    if (!row.name) refuse("NAME_REQUIRED", 400, { field: "name" });
  }
  for (const [field, [column, max]] of Object.entries(TEXT_FIELDS)) {
    if (input[field] !== undefined) row[column] = cleanText(input[field], field, max);
  }
  if (row.panel_url) row.panel_url = cleanPanelUrl(row.panel_url);
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== "boolean") {
      refuse("INVALID_FIELD", 400, { field: "isActive" });
    }
    row.is_active = input.isActive;
  }
  if (input.freeFrom !== undefined || input.paidFrom !== undefined) {
    Object.assign(row, freePeriod(input, now));
  }
  return row;
}

/* «2026-12-01» → «2026-12» */
const monthOf = (day) => (day ? String(day).slice(0, 7) : null);

function serviceView(row) {
  return {
    id: row.id,
    name: row.name,
    purpose: row.purpose ?? null,
    planName: row.plan_name ?? null,
    isActive: row.is_active,
    ownerName: row.owner_name ?? null,
    panelUrl: row.panel_url ?? null,
    notes: row.notes ?? null,
    freeFrom: monthOf(row.free_from),
    paidFrom: monthOf(row.paid_from),
    updatedAt: row.updated_at,
  };
}

/* O valor de um mês. Serve à linha do custo e às cópias do registo. */
function valueView(value) {
  if (!value) return null;
  return {
    amountCents: value.amount_cents,
    source: value.source,
    originalAmountCents: value.original_amount_cents ?? null,
    originalCurrency: value.original_currency ?? null,
    note: value.note ?? null,
  };
}

function costView(row, emails = {}) {
  if (!row) return null;
  return {
    serviceId: row.service_id,
    month: monthOf(row.month),
    ...valueView(row),
    updatedAt: row.updated_at,
    updatedBy: emails[row.updated_by] ?? null,
  };
}

export async function getPlatformServices() {
  return (await listPlatformServices()).map(serviceView);
}

export async function createPlatformService(input, { userId = null } = {}) {
  const row = serviceRow({ ...input, name: input?.name ?? "" });
  try {
    return serviceView(await insertPlatformService({ ...row, updated_by: userId }));
  } catch (error) {
    if (error?.code === UNIQUE_VIOLATION) refuse("SERVICE_NAME_TAKEN", 409, { field: "name" });
    throw error;
  }
}

export async function editPlatformService(serviceId, input, { userId = null } = {}) {
  const patch = serviceRow(input);
  if (Object.keys(patch).length === 0) refuse("NOTHING_TO_CHANGE");

  let row;
  try {
    row = await updatePlatformService(serviceId, { ...patch, updated_by: userId });
  } catch (error) {
    if (error?.code === UNIQUE_VIOLATION) refuse("SERVICE_NAME_TAKEN", 409, { field: "name" });
    throw error;
  }
  if (!row) refuse("SERVICE_NOT_FOUND", 404);
  return serviceView(row);
}

/*
 * Só se apaga um serviço que nunca teve valores. Com valores (mesmo que já
 * retirados, porque o registo fica), passa a inativo. Decide a base de dados.
 */
export async function removePlatformService(serviceId) {
  let removed;
  try {
    removed = await deletePlatformService(serviceId);
  } catch (error) {
    if (error?.code === FOREIGN_KEY_VIOLATION) refuse("SERVICE_HAS_COSTS", 409);
    throw error;
  }
  if (!removed) refuse("SERVICE_NOT_FOUND", 404);
}

/* Os custos de um intervalo de meses («2026-01» a «2026-12», incluídos). */
export async function getServiceCosts({ from, to }) {
  if (!isMonth(from) || !isMonth(to)) refuse("INVALID_MONTH");
  const months = monthCount(from, to);
  if (months < 1 || months > MAX_MONTH_RANGE) {
    refuse("INVALID_RANGE", 400, { limit: MAX_MONTH_RANGE });
  }

  const rows = await listServiceCosts({ from: `${from}-01`, to: `${to}-01` });
  const emails = await creatorEmails(rows.map((row) => row.updated_by));
  return rows.map((row) => costView(row, emails));
}

/* Valor e moeda da fatura original: os dois ou nenhum. */
function originalValue({ originalAmount, originalCurrency }) {
  const hasAmount = originalAmount !== undefined && originalAmount !== null && originalAmount !== "";
  const currency = typeof originalCurrency === "string" ? originalCurrency.trim().toUpperCase() : "";
  if (!hasAmount && !currency) return { originalAmountCents: null, originalCurrency: null };

  const cents = parseAmountToCents(originalAmount);
  if (cents === null || cents > MAX_COST_CENTS || !/^[A-Z]{3}$/.test(currency)) {
    refuse("INVALID_ORIGINAL_AMOUNT", 400, { field: "originalAmount" });
  }
  return { originalAmountCents: cents, originalCurrency: currency };
}

async function writeCost(cost) {
  try {
    return await setServiceCost(cost);
  } catch (error) {
    if (error?.message?.includes("SERVICE_NOT_FOUND")) refuse("SERVICE_NOT_FOUND", 404);
    throw error;
  }
}

function costMonth(month, now) {
  if (!isMonth(month)) refuse("INVALID_MONTH");
  if (month > currentMonth(now)) refuse("MONTH_IN_FUTURE");
  return `${month}-01`;
}

/** Regista ou corrige o valor de um serviço num mês. */
export async function saveServiceCost(
  { serviceId, month, amount, source, originalAmount, originalCurrency, note },
  { userId = null, now = new Date() } = {},
) {
  const day = costMonth(month, now);

  const amountCents = parseAmountToCents(amount);
  if (amountCents === null || amountCents > MAX_COST_CENTS) {
    refuse("INVALID_AMOUNT", 400, { field: "amount" });
  }
  if (!COST_SOURCES.includes(source)) refuse("INVALID_SOURCE", 400, { field: "source" });

  const row = await writeCost({
    serviceId,
    month: day,
    amountCents,
    source,
    ...originalValue({ originalAmount, originalCurrency }),
    note: cleanText(note ?? null, "note", 300),
    userId,
  });
  return costView(row, await creatorEmails([row?.updated_by]));
}

/** Retira o valor de um mês, que volta a «por registar». */
export async function clearServiceCost(
  { serviceId, month },
  { userId = null, now = new Date() } = {},
) {
  await writeCost({ serviceId, month: costMonth(month, now), userId });
}

/* Quem mudou o valor de um mês, quando, e o que estava antes. */
export async function getServiceCostHistory({ serviceId, month }) {
  if (!isMonth(month)) refuse("INVALID_MONTH");
  const rows = await listServiceCostChanges({ serviceId, month: `${month}-01` });
  const emails = await creatorEmails(rows.map((row) => row.changed_by));
  return rows.map((row) => ({
    id: row.id,
    before: valueView(row.old_value),
    after: valueView(row.new_value),
    changedAt: row.changed_at,
    changedBy: emails[row.changed_by] ?? null,
  }));
}
