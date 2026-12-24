import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as ordersApi from "@/api/sales/orders"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { OrderTable } from "./OrderTable"

vi.mock("@/api/sales/orders", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/sales/orders")>()),
  listOrders: vi.fn(),
  getOrder: vi.fn(),
  packOrder: vi.fn(),
  shipOrder: vi.fn(),
  listShippingProviders: vi.fn()
}))
vi.mock("@/api/integration/channels", () => ({ listChannelConnections: vi.fn().mockResolvedValue([]) }))
vi.mock("@/api/sales/operations", () => ({ listSalesChannels: vi.fn().mockResolvedValue({ data: [] }) }))
vi.mock("@/api/catalog/variants", () => ({ listActiveVariants: vi.fn().mockResolvedValue([]) }))
vi.mock("@/api/platform/tenant", () => ({ getCurrentTenant: vi.fn().mockResolvedValue({ name: "Cửa hàng A" }) }))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn().mockResolvedValue({ data: [] }) }))

const towel = { id: "i1", sku: "KB-05", name: "Khăn bông", quantity: 1, unitPrice: 49000, lineTotal: 49000 }

const open = async (items: unknown[]) => {
  vi.mocked(ordersApi.listOrders).mockResolvedValue({
    data: [{
      id: "u1", code: "DH-1", branchId: "b1", version: 1, status: "confirmed", orderStatus: "confirmed",
      fulfillmentStatus: "unfulfilled", paymentMethod: "cod", customerName: "An", totalAmount: 49000, itemCount: 1,
      createdBy: "u", createdAt: "2026-11-17T02:15:00.000Z", items, channel: { type: "pos", name: "POS" }
    }],
    pagination: { currentPage: 1, totalPages: 1, totalRecords: 1, limit: 25 }
  } as never)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OrderTable />
    </QueryClientProvider>
  )
  return (await screen.findByText("DH-1")).closest("article") as HTMLElement
}

const openLabel = async () => {
  const row = await open([towel])
  await waitFor(() => expect(ordersApi.listShippingProviders).toHaveBeenCalled())
  fireEvent.click(within(row).getByRole("button", { name: "Đóng gói & In" }))
  const dialog = await screen.findByRole("dialog")
  await within(dialog).findByRole("option", { name: "Giao hàng nhanh" })
  return { dialog, confirm: within(dialog).getByRole("button", { name: /Xác nhận/ }) as HTMLButtonElement }
}

describe("orders show only what the server knows", () => {
  beforeEach(() => {
    vi.mocked(ordersApi.getOrder).mockResolvedValue({ version: 1 } as never)
    vi.mocked(ordersApi.packOrder).mockResolvedValue({} as never)
    vi.mocked(ordersApi.shipOrder).mockResolvedValue({} as never)
    vi.mocked(ordersApi.listShippingProviders).mockResolvedValue([
      { id: "p1", name: "Giao hàng nhanh", type: "ghn", status: "active" },
      { id: "p2", name: "Tự giao hàng", type: "self", status: "active" }
    ] as never)
    useStoreAuth.setState({
      tokens: { userId: "u", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
    })
  })
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    useStoreAuth.setState({ tokens: null })
  })

  it("lists the newest order first by default, not the marketplace ones", async () => {
    const order = (code: string, type: string, createdAt: string) => ({
      id: code, code, branchId: "b1", version: 1, status: "confirmed", orderStatus: "confirmed",
      fulfillmentStatus: "unfulfilled", paymentMethod: "cod", customerName: "An", totalAmount: 49000, itemCount: 1,
      createdBy: "u", createdAt, items: [towel], channel: { type, name: type }
    })
    // the server answers newest first
    vi.mocked(ordersApi.listOrders).mockResolvedValue({
      data: [
        order("DH-COUNTER", "pos", "2026-11-17T09:00:00.000Z"),
        order("DH-LAZADA", "lazada", "2026-11-16T09:00:00.000Z")
      ],
      pagination: { currentPage: 1, totalPages: 1, totalRecords: 2, limit: 25 }
    } as never)
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <OrderTable />
      </QueryClientProvider>
    )
    await screen.findByText("DH-COUNTER")

    expect(screen.getAllByRole("article")[0].textContent).toContain("DH-COUNTER")
    expect((screen.getByDisplayValue("Thời gian tạo mới nhất") as HTMLSelectElement).value).toBe("newest")
  })

  it.each([
    ["cancelled", "orderStatus", "cancelled"],
    ["unpaid", "paymentStatus", "unpaid"]
  ])("sends the %s filter in the form the orders API reads, not as an array", async (option, param, value) => {
    await open([towel])
    const filter = document.querySelector(`option[value="${option}"]`)?.closest("select") as HTMLSelectElement
    fireEvent.change(filter, { target: { value: option } })
    await waitFor(() => expect(ordersApi.listOrders).toHaveBeenLastCalledWith(expect.objectContaining({ [param]: value })))
  })

  it("shows no picture and no variant for a product that has none", async () => {
    const row = await open([towel])
    expect(within(row).getByText("Khăn bông")).toBeTruthy()
    expect(row.querySelector("img")).toBeNull()
    expect(row.textContent).not.toMatch(/Color Family|Freesize/)
  })

  it("shows the number of products, not a sample one, when the lines are not loaded", async () => {
    vi.mocked(ordersApi.getOrder).mockRejectedValue(new Error("down"))
    const row = await open([])
    expect(within(row).getByText("1 sản phẩm")).toBeTruthy()
    expect(row.textContent).not.toMatch(/Áo|SOMI|POLO/)
  })

  it("asks for the carrier's tracking code instead of making one up", async () => {
    const { dialog, confirm } = await openLabel()
    const input = within(dialog).getByRole("textbox", { name: /Mã vận đơn/ }) as HTMLInputElement
    expect(input.value).toBe("")
    expect(dialog.textContent).not.toContain("LEXVN")
    expect(confirm.disabled).toBe(true)

    fireEvent.change(input, { target: { value: " ghn123 " } })
    fireEvent.click(confirm)
    await waitFor(() => expect(ordersApi.shipOrder).toHaveBeenCalledWith("u1", expect.objectContaining({ trackingCode: "GHN123" })))
  })

  it("does not need a tracking code when the store delivers itself", async () => {
    const { dialog, confirm } = await openLabel()
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "p2" } })
    expect(confirm.disabled).toBe(false)
    fireEvent.click(confirm)
    await waitFor(() => expect(ordersApi.shipOrder).toHaveBeenCalledWith("u1", expect.objectContaining({ trackingCode: null })))
  })
})
