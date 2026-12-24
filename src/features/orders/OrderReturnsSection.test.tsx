import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import * as api from "@/api/sales/returns"
import { OrderReturnsSection } from "./OrderReturnsSection"

vi.mock("@/api/sales/returns", () => ({
  listOrderReturnDetails: vi.fn(),
  rejectOrderReturn: vi.fn(),
  settleOrderReturn: vi.fn()
}))

const ret = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  code: "TH-0001",
  status: "COMPLETED",
  totalRefundAmount: 90000,
  inventoryReceiptId: "pn1",
  note: "Sản phẩm lỗi",
  createdAt: "2026-12-25T03:00:00.000Z",
  items: [{ orderItemId: "i1", skuCode: "AO-DEN-M", productName: "Áo thun", returnQty: "1.000", refundAmount: 90000 }],
  refundRequests: [{ id: "f1", amount: 90000, method: "CASH", status: "CONFIRMED" }],
  ...over
})

const onChanged = vi.fn().mockResolvedValue(undefined)
const show = (rows: unknown[]) => {
  vi.mocked(api.listOrderReturnDetails).mockResolvedValue(rows as never)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OrderReturnsSection orderId="o1" onChanged={onChanged} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(cleanup)

it("shows what came back, the money and the stock of a finished return, with nothing left to do", async () => {
  show([ret()])
  expect(await screen.findByText("TH-0001")).toBeTruthy()
  expect(screen.getByText("Hoàn tất")).toBeTruthy()
  expect(screen.getByText(/Áo thun/)).toBeTruthy()
  expect(screen.getByText(/Đã nhập lại kho/)).toBeTruthy()
  expect(screen.getByText(/Đã hoàn 90.000 ₫/)).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
})

it("lets a manager approve a waiting return", async () => {
  const waiting = ret({ status: "REQUESTED", inventoryReceiptId: null, refundRequests: [] })
  show([waiting])
  vi.mocked(api.settleOrderReturn).mockResolvedValue(ret() as never)
  expect(await screen.findByText("Chờ duyệt")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Duyệt, hoàn tiền mặt" }))
  await waitFor(() => expect(api.settleOrderReturn).toHaveBeenCalledWith(waiting, "CASH"))
  await waitFor(() => expect(onChanged).toHaveBeenCalled())
})

it("needs a reason to reject", async () => {
  show([ret({ status: "REQUESTED", inventoryReceiptId: null, refundRequests: [] })])
  fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }))
  const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Xác nhận từ chối" })
  expect(confirm.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText("Lý do từ chối"), { target: { value: "Quá hạn đổi trả" } })
  fireEvent.click(confirm)
  await waitFor(() => expect(api.rejectOrderReturn).toHaveBeenCalledWith("r1", "Quá hạn đổi trả"))
})

it("shows nothing for an order without returns", async () => {
  show([])
  await waitFor(() => expect(api.listOrderReturnDetails).toHaveBeenCalled())
  expect(screen.queryByText(/Phiếu trả hàng/)).toBeNull()
})

it("finishes a return that stopped after it was approved", async () => {
  const stopped = ret({ status: "APPROVED", inventoryReceiptId: null, refundRequests: [] })
  show([stopped])
  vi.mocked(api.settleOrderReturn).mockResolvedValue(ret() as never)
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn tất, hoàn tiền mặt" }))
  await waitFor(() => expect(api.settleOrderReturn).toHaveBeenCalledWith(stopped, "CASH"))
  expect(screen.queryByRole("button", { name: "Từ chối" })).toBeNull()
})
