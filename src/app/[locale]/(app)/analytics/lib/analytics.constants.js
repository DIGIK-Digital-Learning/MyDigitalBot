/**
 * Opções disponíveis para filtrar as métricas por período.
 */
export const PERIOD_OPTIONS = [
  { value: "all", labelKey: "periods.all" },
  { value: "7d", labelKey: "periods.last7Days" },
  { value: "30d", labelKey: "periods.last30Days" },
  { value: "90d", labelKey: "periods.last90Days" },
];

/**
 * Chave usada no localStorage para guardar as secções visíveis.
 */
export const SECTION_STORAGE_KEY = "analytics.visibleSections";

/**
 * Secções visíveis por defeito.
 */
export const DEFAULT_VISIBLE_SECTIONS = {
  overview: true,
  activity: true,
  automations: true,
  engagement: true,
  distribution: true,
  rankings: true,
  trends: true,
  summary: true,
};

/**
 * Passos "limpos" para o máximo do eixo dos gráficos.
 */
export const NICE_STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/**
 * Medalhas dos três primeiros lugares no ranking de links.
 */
export const MEDALS = ["gold", "silver", "bronze"];
