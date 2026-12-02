import { listProductVariants, type CatalogVariantRow } from "@/api/catalog/products"
import { listStockThresholds, listWarehouseStocks, type StockLevel, type StockSummary } from "./stock"

const CATALOG_BATCH_SIZE = 100

async function readWarehouseBalances(warehouseId: string, signal?: AbortSignal) {
  const first = await listWarehouseStocks(warehouseId, { signal })
  const balances = new Map(first.data.map((balance) => [balance.skuId, balance]))

  for (let page = 2; page <= first.pagination.totalPages; page++) {
    const next = await listWarehouseStocks(warehouseId, { page, signal })
    for (const balance of next.data) balances.set(balance.skuId, balance)
  }

  return balances
}

async function readVariants(skuIds: string[], signal?: AbortSignal) {
  const variants = new Map<string, CatalogVariantRow>()
  for (let start = 0; start < skuIds.length; start += CATALOG_BATCH_SIZE) {
    const ids = skuIds.slice(start, start + CATALOG_BATCH_SIZE).join(",")
    const page = await listProductVariants({ ids, limit: CATALOG_BATCH_SIZE }, signal)
    for (const variant of page.data) variants.set(variant.variantId, variant)
  }
  return variants
}

export async function getWarehouseOverview(
  branchId: string | null,
  warehouseId: string,
  signal?: AbortSignal
): Promise<{ rows: StockLevel[]; summary: StockSummary }> {
  const [balances, thresholds] = await Promise.all([
    readWarehouseBalances(warehouseId, signal),
    listStockThresholds(warehouseId, false, signal)
  ])
  const thresholdsBySku = new Map(thresholds.map((threshold) => [threshold.skuId, threshold]))
  const skuIds = [...new Set([...balances.keys(), ...thresholdsBySku.keys()])]
  const variants = await readVariants(skuIds, signal)
  const rows: StockLevel[] = []
  const summary: StockSummary = {
    branchId, skuCount: skuIds.length, onHand: 0, reserved: 0, available: 0, inTransit: 0, belowMinCount: 0, outOfStockCount: 0, stockValue: 0
  }
  let onHandMillis = 0
  let reservedMillis = 0
  let availableMillis = 0
  let inTransitMillis = 0

  for (const skuId of skuIds) {
    const balance = balances.get(skuId)
    const threshold = thresholdsBySku.get(skuId) ?? balance
    const quantity = balance ?? threshold
    const variant = variants.get(skuId)
    const onHand = Number(quantity?.onHandQty ?? 0)
    const reserved = Number(quantity?.reservedQty ?? 0)
    const available = Number(quantity?.availableQty ?? 0)
    const minQuantity = threshold?.minQty == null ? null : Number(threshold.minQty)
    const maxQuantity = threshold?.maxQty == null ? null : Number(threshold.maxQty)
    const level = available <= 0 ? "out_of_stock" : minQuantity !== null && available < minQuantity ? "below_min" : "ok"

    rows.push({
      branchId, variantId: skuId, sku: variant?.skuCode ?? null, name: variant?.name ?? null,
      variantLabel: variant?.label ?? null, barcode: variant?.barcode ?? null,
      onHand, reserved, available,
      inTransit: Number(balance?.inTransitQty ?? 0),
      avgUnitCost: balance?.avgUnitCost ?? 0,
      valuationAmount: balance?.valuationAmount ?? 0,
      minQuantity, maxQuantity, level
    })
    onHandMillis += Math.round(onHand * 1000)
    reservedMillis += Math.round(reserved * 1000)
    availableMillis += Math.round(available * 1000)
    inTransitMillis += Math.round(Number(balance?.inTransitQty ?? 0) * 1000)
    summary.stockValue += balance?.valuationAmount ?? 0
    if (level === "below_min") summary.belowMinCount++
    if (level === "out_of_stock") summary.outOfStockCount++
  }

  summary.onHand = onHandMillis / 1000
  summary.reserved = reservedMillis / 1000
  summary.available = availableMillis / 1000
  summary.inTransit = inTransitMillis / 1000
  rows.sort((left, right) => (left.name ?? "").localeCompare(right.name ?? "", "vi") || left.variantId.localeCompare(right.variantId))
  return { rows, summary }
}

const csvColumns = [
  "branchId", "branchName", "variantId", "sku", "name", "barcode", "onHand", "reserved", "available", "inTransit", "avgUnitCost", "valuationAmount", "minQuantity", "maxQuantity", "level"
] as const

function quoteCsvCell(value: string | number | null | undefined) {
  const text = String(value ?? "")
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safeText.replace(/"/g, '""')}"`
}

export function exportWarehouseOverview(branchName: string, rows: StockLevel[]) {
  const lines = [csvColumns.map(quoteCsvCell).join(",")]
  for (const row of rows) {
    lines.push(csvColumns.map((column) => quoteCsvCell(column === "branchName" ? branchName : row[column])).join(","))
  }

  return new Blob([`\uFEFF${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" })
}
