import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as ordersApi from "@/api/sales/orders"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

vi.mock("@/api/sales/orders", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/sales/orders")>()
  return {
    ...original,
    listOrders: vi.fn(),
    getOrder: vi.fn().mockResolvedValue({ version: 1 }),
    listShippingProviders: vi.fn().mockResolvedValue([]),
    confirmOrder: vi.fn().mockResolvedValue({})
  }
})
vi.mock("@/api/catalog/variants", () => ({
  listActiveVariants: vi.fn().mockResolvedValue([])
}))

import { OrderTable } from "./OrderTable"

const apiOrder = (code: string, allowedActions: string[]) => ({
  id: `uuid-${code}`,
  code,
  branchId: "b1",
  version: 1,
  status: "confirmed",
  orderStatus: "PENDING",
  paymentMethod: "cod",
  customerName: "An",
  totalAmount: 100000,
  itemCount: 1,
  createdBy: "u",
  createdAt: "2026-11-17T02:15:00.000Z",
  items: [],
  channel: { type: "marketplace", name: "Lazada" },
  allowedActions
})

const renderTable = (orders: ReturnType<typeof apiOrder>[]) => {
  vi.mocked(ordersApi.listOrders).mockResolvedValue({
    data: orders,
    pagination: {
      currentPage: 1,
      totalPages: 1,
      totalItems: orders.length,
      pageSize: 25
    }
  } as never)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <OrderTable />
    </QueryClientProvider>
  )
}

describe("order row actions follow the steps the server allows", () => {
  beforeEach(() => {
    useStoreAuth.setState({
      tokens: {
        userId: "u",
        accessToken: "t",
        refreshToken: "r",
        tokenExpires: Date.now() + 3600_000,
        tenantId: "t1",
        tenants: []
      }
    })
  })
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    useStoreAuth.setState({ tokens: null })
  })

  it("offers 'Xác nhận đơn', not packing, on a pending order", async () => {
    renderTable([apiOrder("DH000022", ["confirm", "cancel"])])
    const row = (await screen.findByText("DH000022")).closest(
      "article"
    ) as HTMLElement
    expect(
      within(row).getByRole("button", { name: "Xác nhận đơn" })
    ).toBeTruthy()
    expect(
      within(row).queryByRole("button", { name: /Đóng gói & In/ })
    ).toBeNull()
  })

  it("offers packing on a confirmed order and 'Giao đi' on a packed one", async () => {
    renderTable([
      apiOrder("DH000001", ["pack", "cancel"]),
      apiOrder("DH000002", ["ship", "cancel"])
    ])
    const confirmed = (await screen.findByText("DH000001")).closest(
      "article"
    ) as HTMLElement
    const packed = screen
      .getByText("DH000002")
      .closest("article") as HTMLElement
    expect(
      within(confirmed).getByRole("button", { name: "Đóng gói & In" })
    ).toBeTruthy()
    expect(
      within(packed).getByRole("button", { name: "Giao đi & In" })
    ).toBeTruthy()
  })

  it("renders the 'Thêm lựa chọn' menu outside the clipped section and lists only allowed steps", async () => {
    const { container } = renderTable([
      apiOrder("DH000022", ["confirm", "cancel"])
    ])
    fireEvent.click(
      await screen.findByRole("button", { name: /Thêm lựa chọn/ })
    )
    const menu = await screen.findByRole("menu")
    expect(container.contains(menu)).toBe(false)
    expect(document.body.contains(menu)).toBe(true)
    expect(screen.getByText(/Xác nhận & Giữ tồn/)).toBeTruthy()
    expect(screen.getByText(/Hủy đơn & Hoàn giữ tồn/)).toBeTruthy()
    expect(screen.queryByText(/Đóng gói & In AWB/)).toBeNull()
    expect(screen.queryByText(/Xác nhận Đã giao hàng/)).toBeNull()
    fireEvent.click(screen.getByText(/Xác nhận & Giữ tồn/))
    await waitFor(() => expect(ordersApi.confirmOrder).toHaveBeenCalled())
  })
})
