/*
 * Converte o que vem do ecrã («299», «299,90», 299.9) em cêntimos.
 * Devolve null se não for um valor válido.
 */
export function parseAmountToCents(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value * 100);
  }
  const text = String(value ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}
