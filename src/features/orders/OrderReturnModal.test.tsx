import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { AxiosError, type AxiosResponse } from "axios"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as stockApi from "@/api/inventory/stock"
import * as ordersApi from "@/api/sales/orders"
import * as returnsApi from "@/api/sales/returns"
import { OrderReturnModal } from "./OrderReturnModal"

vi.mock("@/api/sales/orders", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/sales/orders")>()
  return { ...original, createOrderReturn: vi.fn(), getOrder: vi.fn() }
})
vi.mock("@/api/sales/returns", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/sales/returns")>()
  return { ...original, listOrderReturnDetails: vi.fn(), getOrderReturn: vi.fn() }
})
vi.mock("@/api/inventory/stock", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/inventory/stock")>()
  return { ...original, listStockLevels: vi.fn() }
})

const order = {
  id: "ORD-1",
  orderUuid: "uuid-1",
  branchId: "b1",
  channel: "Tại cửa hàng",
  customer: "An"
}

/** Three shirts at 100.000 with 30.000 off the line: 270.000 was paid */
const shirt = {
  id: "i1",
  variantId: "v1",
  sku: "AO-DEN-M",
  name: "Áo thun",
  variantName: "Đen / M",
  quantity: 3,
  unitPrice: 100000,
  lineTotal: 270000
}

const detail = (over: Record<string, unknown> = {}) =>
  ({ id: "uuid-1", items: [shirt], paidAmount: 270000, payments: [], ...over }) as never

const returned = (over: Record<string, unknown> = {}) =>
  ({
    id: "r1",
    code: "TH-0001",
    status: "COMPLETED",
    totalRefundAmount: 90000,
    inventoryReceiptId: "pn1",
    note: null,
    createdAt: "2026-12-25T03:00:00.000Z",
    items: [
      { orderItemId: "i1", skuCode: "AO-DEN-M", productName: "Áo thun", returnQty: "1.000", refundAmount: 90000 }
    ],
    refundRequests: [{ id: "f1", amount: 90000, method: "CASH", status: "CONFIRMED" }],
    ...over
  }) as never

const stock = (available: number) =>
  ({ data: [{ variantId: "v1", sku: "AO-DEN-M", onHand: available, available }] }) as never

const refusal = (data: unknown) =>
  new AxiosError("409", "409", undefined, undefined, { status: 409, data } as AxiosResponse)

const renderModal = async () => {
  const onSuccess = vi.fn().mockResolvedValue(undefined)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <OrderReturnModal order={order} isDemo={false} onClose={vi.fn()} onSuccess={onSuccess} />
    </QueryClientProvider>
  )
  await screen.findByText("Áo thun")
  return onSuccess
}

const quantity = () => screen.getByLabelText<HTMLInputElement>("Số lượng trả AO-DEN-M")
const submit = () => screen.getByRole<HTMLButtonElement>("button", { name: "Xác nhận trả hàng" })
const refund = () => screen.getByTestId("return-refund-total").textContent

beforeEach(() => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue(detail())
  vi.mocked(returnsApi.listOrderReturnDetails).mockResolvedValue([])
  vi.mocked(returnsApi.getOrderReturn).mockResolvedValue(returned())
  vi.mocked(stockApi.listStockLevels).mockResolvedValue(stock(7))
  vi.mocked(ordersApi.createOrderReturn).mockResolvedValue({ id: "r1" })
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe("OrderReturnModal", () => {
  it("shows the variant, SKU, sold quantity and current stock, and starts with nothing selected", async () => {
    await renderModal()
    expect(screen.getByText("Đen / M")).toBeTruthy()
    expect(screen.getByText(/AO-DEN-M/)).toBeTruthy()
    expect(screen.getByText("Đã mua 3")).toBeTruthy()
    expect(await screen.findByText("Tồn hiện tại 7")).toBeTruthy()
    expect(quantity().value).toBe("0")
    expect(submit().disabled).toBe(true)
  })

  it("selects the only unit of an order by itself", async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValue(
      detail({ items: [{ ...shirt, quantity: 1, lineTotal: 90000 }], paidAmount: 90000 })
    )
    await renderModal()
    await waitFor(() => expect(quantity().value).toBe("1"))
    expect(refund()).toBe("90.000 ₫")
  })

  it("refunds what the customer paid, not the price before the discount", async () => {
    await renderModal()
    fireEvent.change(quantity(), { target: { value: "2" } })
    expect(refund()).toBe("180.000 ₫")
    fireEvent.click(submit())
    await waitFor(() =>
      expect(ordersApi.createOrderReturn).toHaveBeenCalledWith("uuid-1", {
        items: [{ orderItemId: "i1", quantity: 2 }],
        reason: "Sản phẩm lỗi",
        restock: true,
        refund: { method: "cash", amount: 180000 }
      })
    )
  })

  it("only offers what is still returnable, and gives the rest of the money back with the last units", async () => {
    vi.mocked(ordersApi.getOrder).mockResolvedValue(
      detail({ items: [{ ...shirt, lineTotal: 100000 }], paidAmount: 100000 })
    )
    vi.mocked(returnsApi.listOrderReturnDetails).mockResolvedValue([
      returned({
        totalRefundAmount: 33333,
        items: [
          { orderItemId: "i1", skuCode: "AO-DEN-M", productName: "Áo thun", returnQty: "1.000", refundAmount: 33333 }
        ],
        refundRequests: [{ id: "f1", amount: 33333, method: "CASH", status: "CONFIRMED" }]
      })
    ])
    await renderModal()
    expect(screen.getByText("Đã trả 1")).toBeTruthy()
    fireEvent.change(quantity(), { target: { value: "9" } })
    expect(quantity().value).toBe("2")
    expect(refund()).toBe("66.667 ₫")
  })

  it("does not count a rejected return", async () => {
    vi.mocked(returnsApi.listOrderReturnDetails).mockResolvedValue([
      returned({ status: "REJECTED", refundRequests: [] })
    ])
    await renderModal()
    fireEvent.change(quantity(), { target: { value: "3" } })
    expect(quantity().value).toBe("3")
  })

  it("shows the return code, the refund and the stock before and after", async () => {
    vi.mocked(stockApi.listStockLevels).mockResolvedValueOnce(stock(7)).mockResolvedValue(stock(8))
    const onSuccess = await renderModal()
    await screen.findByText("Tồn hiện tại 7")
    fireEvent.change(quantity(), { target: { value: "1" } })
    fireEvent.click(submit())
    const result = await screen.findByRole("status", { name: "Kết quả trả hàng" })
    expect(within(result).getByText("Đã trả hàng và hoàn tiền")).toBeTruthy()
    expect(within(result).getByText("TH-0001")).toBeTruthy()
    expect(within(result).getByText("7 → 8")).toBeTruthy()
    expect(within(result).getAllByText("90.000 ₫").length).toBeGreaterThan(0)
    expect(onSuccess).toHaveBeenCalled()
  })

  it("says the return waits for approval instead of claiming a refund", async () => {
    vi.mocked(returnsApi.getOrderReturn).mockResolvedValue(
      returned({ status: "REQUESTED", inventoryReceiptId: null, refundRequests: [] })
    )
    await renderModal()
    fireEvent.change(quantity(), { target: { value: "1" } })
    fireEvent.click(submit())
    const result = await screen.findByRole("status", { name: "Kết quả trả hàng" })
    expect(within(result).getByText("Phiếu trả đang chờ quản lý duyệt")).toBeTruthy()
    expect(within(result).getByText(/Chưa nhập lại kho, chưa hoàn tiền/)).toBeTruthy()
    expect(within(result).queryByText(/→/)).toBeNull()
  })

  it("explains SHIFT_REQUIRED and does not report success", async () => {
    vi.mocked(ordersApi.createOrderReturn).mockRejectedValue(refusal({ errorCode: "SHIFT_REQUIRED" }))
    const onSuccess = await renderModal()
    fireEvent.change(quantity(), { target: { value: "1" } })
    fireEvent.click(submit())
    expect(
      await screen.findByText("Cần có ca thu ngân đang mở để hoàn tiền mặt. Hãy mở ca bán hàng trước.")
    ).toBeTruthy()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it("shows the server message for other refusals", async () => {
    vi.mocked(ordersApi.createOrderReturn).mockRejectedValue(refusal({ message: "Đơn đã được trả đủ." }))
    await renderModal()
    fireEvent.change(quantity(), { target: { value: "1" } })
    fireEvent.click(submit())
    expect(await screen.findByText("Đơn đã được trả đủ.")).toBeTruthy()
  })

  const noAnswer = () => new AxiosError("504", "504", undefined, undefined, { status: 504, data: "" } as AxiosResponse)

  it("follows a return the server is still finishing when the answer never came", async () => {
    vi.mocked(ordersApi.createOrderReturn).mockRejectedValue(noAnswer())
    vi.mocked(returnsApi.listOrderReturnDetails)
      .mockResolvedValueOnce([returned({ id: "r0", code: "TH-0000", items: [] })])
      .mockResolvedValueOnce([
        returned({ status: "APPROVED", inventoryReceiptId: null, refundRequests: [] }),
        returned({ id: "r0", code: "TH-0000", items: [] })
      ])
      .mockResolvedValue([returned(), returned({ id: "r0", code: "TH-0000", items: [] })])
    const onSuccess = await renderModal()
    fireEvent.change(quantity(), { target: { value: "1" } })
    fireEvent.click(submit())
    expect(await screen.findByText(/TH-0001/, undefined, { timeout: 5000 })).toBeTruthy()
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(ordersApi.createOrderReturn).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/Vui lòng thử lại/)).toBeNull()
  }, 10_000)

  it("reports the failure when no return was made", async () => {
    vi.mocked(ordersApi.createOrderReturn).mockRejectedValue(noAnswer())
    const onSuccess = await renderModal()
    fireEvent.change(quantity(), { target: { value: "1" } })
    fireEvent.click(submit())
    expect(await screen.findByText(/Vui lòng thử lại/)).toBeTruthy()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it("does not let an order that failed to load be returned", async () => {
    vi.mocked(ordersApi.getOrder).mockRejectedValue(new Error("offline"))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <OrderReturnModal order={order} isDemo={false} onClose={vi.fn()} onSuccess={vi.fn()} />
      </QueryClientProvider>
    )
    expect(await screen.findByText("Không tải được thông tin đơn hàng.")).toBeTruthy()
    expect(submit().disabled).toBe(true)
  })
})
