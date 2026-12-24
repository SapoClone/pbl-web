import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DocumentDetailModal } from "./InventoryExtras"

const open = (document: Record<string, unknown>) =>
  render(<DocumentDetailModal document={{ id: "d1", code: "DOC-1", status: "POSTED", note: null, createdAt: "2026-11-01T00:00:00.000Z", ...document } as never} warehouses={[]} variants={[]} onClose={vi.fn()} />)
const headers = () => screen.getAllByRole("columnheader").map((cell) => cell.textContent)
const cells = () => screen.getAllByRole("cell").map((cell) => cell.textContent)

afterEach(cleanup)

describe("Chi tiết phiếu kho", () => {
  it("shows a receipt as quantity and unit cost, with the status in Vietnamese", () => {
    open({ warehouseId: "wh1", sourceType: "MANUAL", items: [{ id: "l1", skuId: "sku1", qty: "7.000", unitCost: 95000 }] })
    expect(headers()).toEqual(["Sản phẩm", "Số lượng", "Đơn giá"])
    expect(cells()).toEqual(["sku1", "7", "95.000 ₫"])
    expect(screen.getByText("Đã ghi sổ")).toBeTruthy()
    expect(screen.queryByText("POSTED")).toBeNull()
  })

  it("shows an issue as quantity only", () => {
    open({ warehouseId: "wh1", reasonCode: "DAMAGED", items: [{ id: "l1", skuId: "sku1", qty: "2.000", unitCost: 0 }] })
    expect(headers()).toEqual(["Sản phẩm", "Số lượng"])
  })

  it("keeps received, difference and reason for a transfer", () => {
    open({ fromWarehouseId: "a", toWarehouseId: "b", status: "PARTIALLY_RECEIVED", items: [{ id: "l1", skuId: "sku1", transferQty: "5.000", receivedQty: "3.000", discrepancyQty: "1.000", discrepancyReason: "Vỡ" }] })
    expect(headers()).toEqual(["Sản phẩm", "Số lượng", "Đã nhận", "Chênh lệch", "Lý do"])
    expect(cells()).toEqual(["sku1", "5", "3", "1", "Vỡ"])
    expect(screen.getByText("Nhận một phần")).toBeTruthy()
  })

  it("shows a stocktake count, and a dash rather than 0 for a line not counted yet", () => {
    open({ warehouseId: "wh1", status: "COUNTING", items: [{ id: "l1", skuId: "sku1", snapshotOnHandQty: "4.000", countedQty: null, varianceQty: null, reason: null }] })
    expect(headers()).toEqual(["Sản phẩm", "Tồn hệ thống", "Đã đếm", "Chênh lệch", "Lý do"])
    expect(cells()).toEqual(["sku1", "4", "—", "—", "—"])
  })
})
