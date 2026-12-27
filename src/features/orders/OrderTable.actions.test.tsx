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
import * as channelsApi from "@/api/integration/channels"
import * as salesOps from "@/api/sales/operations"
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
vi.mock("@/api/integration/channels", () => ({
  listChannelConnections: vi.fn()
}))
vi.mock("@/api/sales/operations", () => ({ listSalesChannels: vi.fn() }))
vi.mock("@/api/catalog/variants", () => ({
  listActiveVariants: vi.fn().mockResolvedValue([])
}))

import { OrderTable } from "./OrderTable"

const apiOrder = (
  code: string,
  orderStatus: string,
  fulfillmentStatus = "unfulfilled"
) => ({
  id: `uuid-${code}`,
  code,
  branchId: "b1",
  version: 1,
  status: "confirmed",
  orderStatus,
  fulfillmentStatus,
  paymentMethod: "cod",
  customerName: "An",
  totalAmount: 100000,
  itemCount: 1,
  createdBy: "u",
  createdAt: "2026-11-17T02:15:00.000Z",
  items: [],
  channel: { type: "marketplace", name: "Lazada" }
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

const rowOf = async (code: string) =>
  (await screen.findByText(code)).closest("article") as HTMLElement

describe("order rows show the step and only the next action", () => {
  beforeEach(() => {
    vi.mocked(channelsApi.listChannelConnections).mockResolvedValue([
      { provider: "LAZADA" }
    ] as never)
    vi.mocked(salesOps.listSalesChannels).mockResolvedValue({
      data: [
        { type: "pos", status: "active" },
        { type: "website", status: "disabled" }
      ]
    } as never)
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

  it("offers one button per step: confirm, pack, ship, deliver, then none", async () => {
    renderTable([
      apiOrder("DH000001", "new"),
      apiOrder("DH000002", "confirmed"),
      apiOrder("DH000003", "confirmed", "packing"),
      apiOrder("DH000004", "confirmed", "shipping"),
      apiOrder("DH000005", "completed", "delivered"),
      apiOrder("DH000006", "cancelled")
    ])
    expect(
      within(await rowOf("DH000001")).getByRole("button", {
        name: "Xác nhận đơn"
      })
    ).toBeTruthy()
    expect(
      within(await rowOf("DH000002")).getByRole("button", {
        name: "Đóng gói & In"
      })
    ).toBeTruthy()
    expect(
      within(await rowOf("DH000003")).getByRole("button", {
        name: "Giao đi & In"
      })
    ).toBeTruthy()
    expect(
      within(await rowOf("DH000004")).getByRole("button", {
        name: "Xác nhận đã giao"
      })
    ).toBeTruthy()
    const delivered = await rowOf("DH000005")
    expect(
      within(delivered).queryByRole("button", {
        name: /Đóng gói|Giao đi|Xác nhận/
      })
    ).toBeNull()
    expect(
      within(delivered).getAllByText("Đã giao thành công").length
    ).toBeGreaterThan(0)
    expect(
      within(await rowOf("DH000006")).queryByRole("button", {
        name: /Đóng gói|Giao đi|Xác nhận/
      })
    ).toBeNull()
  })

  it("marks the finished steps and the current one in the stepper", async () => {
    renderTable([apiOrder("DH000003", "confirmed", "packing")])
    const stepper = within(await rowOf("DH000003")).getByRole("list", {
      name: /Đã đóng gói, chờ giao đi/
    })
    const items = within(stepper).getAllByRole("listitem")
    expect(items).toHaveLength(4)
    expect(items[2].getAttribute("aria-current")).toBe("step")
    expect(items[0].getAttribute("aria-current")).toBeNull()
  })

  it("renders the 'Thêm lựa chọn' menu outside the clipped section and lists only the steps left", async () => {
    const { container } = renderTable([apiOrder("DH000022", "new")])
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
  })

  it("locks the button after a click so the step cannot be sent twice", async () => {
    let finish: () => void = () => undefined
    vi.mocked(ordersApi.confirmOrder).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({} as never)
        })
    )
    renderTable([apiOrder("DH000022", "new")])
    const button = within(await rowOf("DH000022")).getByRole("button", {
      name: "Xác nhận đơn"
    })
    fireEvent.click(button)
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(true))
    expect(button.textContent).toContain("Đang xử lý")
    fireEvent.click(button)
    await waitFor(() => expect(ordersApi.confirmOrder).toHaveBeenCalledTimes(1))
    finish()
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false))
  })

  it("shows an imported marketplace order as Lazada, not as a counter pickup", async () => {
    renderTable([
      {
        ...apiOrder("DH000001", "confirmed"),
        channel: { type: "marketplace", name: "marketplace" }
      }
    ])
    const row = within(await rowOf("DH000001"))
    expect(row.getByText("Lazada")).toBeTruthy()
    expect(row.getByText("Vận chuyển theo Lazada")).toBeTruthy()
    expect(row.queryByText("Nhận tại quầy POS")).toBeNull()
  })

  it("asks for imported marketplace orders under the Lazada tab", async () => {
    renderTable([apiOrder("DH000001", "confirmed")])
    await screen.findByText("DH000001")
    fireEvent.click(screen.getByRole("button", { name: "Lazada" }))
    await waitFor(() =>
      expect(ordersApi.listOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ channel: "lazada,marketplace" })
      )
    )
  })

  it("shows only the channel tabs the shop really has", async () => {
    renderTable([apiOrder("DH000001", "confirmed")])
    await screen.findByText("DH000001")
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Shopee" })).toBeNull()
    )
    expect(screen.getByRole("button", { name: "Lazada" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Tại cửa hàng" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Website" })).toBeNull()
  })

  it("lists a connected WooCommerce store under the Website tab", async () => {
    vi.mocked(channelsApi.listChannelConnections).mockResolvedValue([
      { provider: "WOOCOMMERCE" }
    ] as never)
    renderTable([apiOrder("DH000001", "confirmed")])
    await screen.findByText("DH000001")
    expect(await screen.findByRole("button", { name: "Website" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Lazada" })).toBeNull()
  })

  it("keeps every tab when the channel lists cannot be loaded", async () => {
    vi.mocked(channelsApi.listChannelConnections).mockRejectedValue(
      new Error("down")
    )
    vi.mocked(salesOps.listSalesChannels).mockRejectedValue(new Error("down"))
    renderTable([apiOrder("DH000001", "confirmed")])
    await screen.findByText("DH000001")
    expect(screen.queryByRole("button", { name: "Shopee" })).toBeNull()
      for (const name of ["Lazada", "Tại cửa hàng", "Website"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy()
    }
  })
})
