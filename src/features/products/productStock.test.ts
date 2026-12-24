import { describe, expect, it } from "vitest"
import type { StockLevel } from "@/api/inventory/stock"
import { stockByVariant, summarizeProductStock } from "./productStock"

const row = (variantId: string, available: number, minQuantity: number | null = null, branchId = "b1") =>
  ({ variantId, available, minQuantity, branchId }) as StockLevel

const variant = (variantId: string, status: "active" | "inactive" | "archived" = "active") => ({ variantId, status })

describe("stockByVariant", () => {
  it("adds up the branches of a variant before comparing with the minimum", () => {
    const stock = stockByVariant([row("v1", 3, 5, "b1"), row("v1", 9, 5, "b2"), row("v2", 4, 10), row("v3", 0, 10)])
    expect(stock.get("v1")).toEqual({ available: 12, level: "ok" })
    expect(stock.get("v2")).toEqual({ available: 4, level: "low" })
    expect(stock.get("v3")).toEqual({ available: 0, level: "out" })
  })

  it("never calls a variant low when no minimum is set", () => {
    expect(stockByVariant([row("v1", 1)]).get("v1")?.level).toBe("ok")
  })
})

describe("summarizeProductStock", () => {
  it("is out only when every variant is out, and counts a variant without a stock row as out", () => {
    const stock = stockByVariant([row("v1", 0)])
    expect(summarizeProductStock([variant("v1"), variant("v2")], stock)).toEqual({
      available: 0, level: "out", outCount: 2, variantCount: 2
    })
  })

  it("is low when only some variants are out", () => {
    const stock = stockByVariant([row("v1", 0), row("v2", 30)])
    expect(summarizeProductStock([variant("v1"), variant("v2")], stock)).toEqual({
      available: 30, level: "low", outCount: 1, variantCount: 2
    })
  })

  it("ignores variants that are no longer sold", () => {
    const stock = stockByVariant([row("v1", 30)])
    expect(summarizeProductStock([variant("v1"), variant("old", "inactive")], stock)?.level).toBe("ok")
  })

  it("has no answer for a product without variants", () => {
    expect(summarizeProductStock([], new Map())).toBeNull()
  })
})
