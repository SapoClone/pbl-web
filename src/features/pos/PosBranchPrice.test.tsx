import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as pricingApi from "@/api/catalog/pricing"
import * as variantsApi from "@/api/catalog/variants"
import * as stockApi from "@/api/inventory/stock"
import * as branchesApi from "@/api/platform/branches"
import * as ordersApi from "@/api/sales/orders"
import * as promotionsApi from "@/api/sales/promotions"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { PosPage } from "./PosPage"

vi.mock("@/api/catalog/pricing", () => ({ listPriceLists: vi.fn(), getPriceListById: vi.fn() }))
vi.mock("@/api/catalog/variants", () => ({ listActiveVariants: vi.fn() }))
vi.mock("@/api/customer/customers", () => ({ listCustomers: vi.fn() }))
vi.mock("@/api/inventory/stock", () => ({ listStock: vi.fn() }))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn() }))
vi.mock("@/api/sales/promotions", () => ({ evaluateCoupon: vi.fn(), listCoupons: vi.fn() }))
vi.mock("@/api/sales/orders", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/sales/orders")>()
  return { ...original, getActivePosShift: vi.fn(), listAvailablePosShifts: vi.fn(), posCheckout: vi.fn(), quotePos: vi.fn() }
})

const list = (patch: object) => ({
  id: "pl-cg",
  status: "ACTIVE",
  startDate: null,
  endDate: null,
  branchIds: ["b2"],
  ...patch
})

describe("POS branch price", () => {
  beforeEach(() => {
    useStoreAuth.setState({
      tokens: { userId: "u1", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
    })
    vi.mocked(branchesApi.listBranches).mockResolvedValue({
      data: [
        { id: "b1", name: "Chi nhánh chính", code: "CN01" },
        { id: "b2", name: "Cầu Giấy", code: "CG01" }
      ]
    } as never)
    vi.mocked(variantsApi.listActiveVariants).mockResolvedValue([
      { variantId: "v-m", productId: "p1", name: "Ao thun", label: "M", skuCode: "AO-M", barcode: null, price: 130000, imageUrl: null, status: "active", category: null, avgCostPrice: 70000 }
    ] as never)
    vi.mocked(stockApi.listStock).mockResolvedValue({ data: [{ sku: "AO-M", name: "Ao thun (M)", available: 20 }] } as never)
    vi.mocked(promotionsApi.listCoupons).mockResolvedValue([])
    vi.mocked(ordersApi.getActivePosShift).mockResolvedValue(null)
    vi.mocked(ordersApi.listAvailablePosShifts).mockResolvedValue([{ id: "s1", status: "OPEN", register: { code: "REG-01" } }] as never)
    vi.mocked(ordersApi.quotePos).mockImplementation(async ({ branchId }) => ({
      lines: [{ variantId: "v-m", unitPrice: branchId === "b2" ? 199000 : 130000 }]
    }))
    vi.mocked(ordersApi.posCheckout).mockResolvedValue({ orderCode: "DH1" } as never)
    vi.mocked(pricingApi.listPriceLists).mockResolvedValue([list({})] as never)
    vi.mocked(pricingApi.getPriceListById).mockResolvedValue(list({ items: [{ variantId: "v-m", price: 199000 }] }) as never)
  })
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  const renderPos = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <PosPage />
      </QueryClientProvider>
    )
  }
  const chooseBranch = (id: string) =>
    fireEvent.change(screen.getByDisplayValue(/Chi nhánh chính|Cầu Giấy/), { target: { value: id } })
  const money = (amount: string) => screen.queryAllByText(new RegExp(amount.replace(".", "\\.")))

  it("charges the price of the chosen branch, also for what is already in the cart", async () => {
    renderPos()
    fireEvent.click(await screen.findByText("Ao thun - M"))
    expect(money("130.000").length).toBeGreaterThan(0)
    expect(money("199.000")).toHaveLength(0)

    chooseBranch("b2")

    await waitFor(() => expect(money("199.000").length).toBeGreaterThan(1))
    expect(money("130.000")).toHaveLength(0)
  })

  it("ignores a price list that is stopped or outside its dates", async () => {
    vi.mocked(pricingApi.listPriceLists).mockResolvedValue([
      list({ status: "INACTIVE" }),
      list({ id: "old", endDate: "2000-01-01" })
    ] as never)
    renderPos()
    await screen.findByText("Ao thun - M")
    chooseBranch("b2")
    await waitFor(() => expect(pricingApi.listPriceLists).toHaveBeenCalled())
    await waitFor(() => expect(money("130.000").length).toBeGreaterThan(0))
    expect(pricingApi.getPriceListById).not.toHaveBeenCalled()
  })

  it("warns when the branch price cannot be loaded", async () => {
    vi.mocked(pricingApi.listPriceLists).mockRejectedValue(new Error("boom"))
    renderPos()
    expect(await screen.findByText(/Không tải được giá riêng của chi nhánh/)).toBeTruthy()
  })

  const payButton = () => screen.getByRole("button", { name: /Thanh toán và tạo đơn/ }) as HTMLButtonElement

  it("takes the cart price from the server's quote and sends it as the expected price", async () => {
    // e.g. a default price list: only the server knows this price
    vi.mocked(ordersApi.quotePos).mockResolvedValue({ lines: [{ variantId: "v-m", unitPrice: 150000 }] })
    renderPos()
    fireEvent.click(await screen.findByText("Ao thun - M"))
    await waitFor(() => expect(payButton().textContent).toContain("150.000"))
    fireEvent.click(payButton())
    await waitFor(() => expect(ordersApi.posCheckout).toHaveBeenCalled())
    expect(vi.mocked(ordersApi.posCheckout).mock.calls[0][0].lines).toEqual([
      { variantId: "v-m", qty: 1, expectedUnitPrice: 150000 }
    ])
  })

  it.each([
    ["is still loading", () => new Promise<never>(() => {})],
    ["failed", () => Promise.reject(new Error("boom"))]
  ])("cannot take payment while the quote %s", async (_, answer) => {
    vi.mocked(ordersApi.quotePos).mockImplementation(answer)
    renderPos()
    fireEvent.click(await screen.findByText("Ao thun - M"))
    await waitFor(() => expect(ordersApi.quotePos).toHaveBeenCalled())
    expect(payButton().disabled).toBe(true)
  })
})
