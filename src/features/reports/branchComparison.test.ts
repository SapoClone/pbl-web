import { describe, expect, it } from "vitest"
import type { BranchComparisonItem } from "@/api/insight/reports"
import { buildBranchRows, rankBranches } from "./branchComparison"

const item = (over: Partial<BranchComparisonItem>): BranchComparisonItem => ({
  branchId: "b1",
  gmv: 0,
  grossSalesRevenue: 0,
  discountTotal: 0,
  returnsAmount: 0,
  netSalesRevenue: 0,
  netCogsAmount: 0,
  grossProfit: 0,
  grossMarginPct: "0.00",
  orderCount: 0,
  completedOrderCount: 0,
  aov: 0,
  ...over
})
const q1 = item({ branchId: "b1", netSalesRevenue: 750_000, grossProfit: 150_000, completedOrderCount: 3, aov: "250000.0000" })
const hn = item({ branchId: "b2", netSalesRevenue: 250_000, grossProfit: 200_000, completedOrderCount: 5, aov: "50000.0000" })
const branches = [
  { id: "b1", name: "Quận 1", status: "active" },
  { id: "b2", name: "Hà Nội", status: "active" }
]

describe("buildBranchRows", () => {
  it("names each branch and works out its share of revenue", () => {
    const rows = buildBranchRows([q1, hn], branches)
    expect(rows.map((r) => [r.name, r.sharePct])).toEqual([["Quận 1", 75], ["Hà Nội", 25]])
  })

  it("adds an active branch without sales at zero, but not a closed one", () => {
    const rows = buildBranchRows([q1], [
      ...branches,
      { id: "b3", name: "Đã đóng", status: "inactive" }
    ])
    expect(rows.map((r) => [r.name, r.netSalesRevenue, r.completedOrderCount])).toEqual([
      ["Quận 1", 750_000, 3],
      ["Hà Nội", 0, 0]
    ])
  })

  it("falls back to a short id when the name is unknown", () => {
    expect(buildBranchRows([item({ branchId: "a1b2c3d4-0000" })], [])[0].name).toBe("Chi nhánh a1b2c3d4")
  })

  it("gives no share when there is no revenue to divide", () => {
    expect(buildBranchRows([], branches).map((r) => r.sharePct)).toEqual([0, 0])
  })
})

describe("rankBranches", () => {
  it.each([
    ["netSalesRevenue", ["b1", "b2"]],
    ["grossProfit", ["b2", "b1"]],
    ["completedOrderCount", ["b2", "b1"]],
    ["aov", ["b1", "b2"]]
  ] as const)("orders by %s, highest first", (metric, ids) => {
    expect(rankBranches(buildBranchRows([hn, q1], branches), metric).map((r) => r.branchId)).toEqual(ids)
  })
})
