import type { StockLevel } from "@/api/inventory/stock"

export type StockState = "out" | "low" | "ok"
export type VariantStock = { available: number; level: StockState }
export type ProductStock = VariantStock & { outCount: number; variantCount: number }

export const stockStateOf = (available: number, minQuantity: number | null): StockState =>
  available <= 0 ? "out" : minQuantity !== null && available < minQuantity ? "low" : "ok"

/** The API answers one row per branch and variant; the products page shows all branches of the member together. */
export const stockByVariant = (rows: StockLevel[]): Map<string, VariantStock> => {
  const totals = new Map<string, { available: number; min: number | null }>()
  for (const row of rows) {
    const total = totals.get(row.variantId) ?? { available: 0, min: null }
    totals.set(row.variantId, {
      available: total.available + row.available,
      min: row.minQuantity === null ? total.min : (total.min ?? 0) + row.minQuantity
    })
  }
  return new Map([...totals].map(([id, { available, min }]) => [id, { available, level: stockStateOf(available, min) }]))
}

/** A variant without a stock row was never received, so it is out of stock. */
export const NO_STOCK: VariantStock = { available: 0, level: "out" }

export const summarizeProductStock = (
  variants: Array<{ variantId: string; status: "active" | "inactive" | "archived" }>,
  stock: Map<string, VariantStock>
): ProductStock | null => {
  const active = variants.filter((variant) => variant.status === "active")
  const counted = active.length > 0 ? active : variants
  if (counted.length === 0) return null
  const levels = counted.map((variant) => stock.get(variant.variantId) ?? NO_STOCK)
  const outCount = levels.filter((item) => item.level === "out").length
  return {
    available: levels.reduce((sum, item) => sum + item.available, 0),
    level: outCount === levels.length ? "out" : levels.some((item) => item.level !== "ok") ? "low" : "ok",
    outCount,
    variantCount: levels.length
  }
}
