import type { BranchComparisonItem } from "@/api/insight/reports"

export type BranchMetric =
  | "netSalesRevenue"
  | "grossProfit"
  | "completedOrderCount"
  | "aov"

export type BranchRow = {
  branchId: string
  name: string
  netSalesRevenue: number
  grossProfit: number
  grossMarginPct: number
  completedOrderCount: number
  aov: number
  sharePct: number
  isProfitProvisional: boolean
}

/** The report only lists branches with sales; the other active ones are added at zero */
export function buildBranchRows(
  items: BranchComparisonItem[],
  branches: Array<{ id: string; name: string; status?: string }>
): BranchRow[] {
  const names = new Map(branches.map((branch) => [branch.id, branch.name]))
  const total = items.reduce((sum, item) => sum + Number(item.netSalesRevenue), 0)
  const rows = items.map((item) => ({
    branchId: item.branchId,
    name: names.get(item.branchId) ?? `Chi nhánh ${item.branchId.slice(0, 8)}`,
    netSalesRevenue: Number(item.netSalesRevenue),
    grossProfit: Number(item.grossProfit),
    grossMarginPct: Number(item.grossMarginPct),
    completedOrderCount: item.completedOrderCount,
    aov: Number(item.aov),
    sharePct: total > 0 ? (Number(item.netSalesRevenue) / total) * 100 : 0,
    isProfitProvisional: Boolean(item.isProfitProvisional)
  }))
  const reported = new Set(items.map((item) => item.branchId))
  const withoutSales = branches
    .filter((branch) => branch.status !== "inactive" && !reported.has(branch.id))
    .map((branch) => ({
      branchId: branch.id,
      name: branch.name,
      netSalesRevenue: 0,
      grossProfit: 0,
      grossMarginPct: 0,
      completedOrderCount: 0,
      aov: 0,
      sharePct: 0,
      isProfitProvisional: false
    }))
  return [...rows, ...withoutSales]
}

export const rankBranches = (rows: BranchRow[], metric: BranchMetric) =>
  [...rows].sort((a, b) => b[metric] - a[metric])
