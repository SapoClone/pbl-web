import { render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as stockApi from "@/api/inventory/stock"
import * as branchApi from "@/api/platform/branches"
import * as salesApi from "@/api/insight/salesSummary"
import * as ordersApi from "@/api/sales/orders"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>
}))
vi.mock("@/features/orders/OrderTable", () => ({ OrderTable: () => <div /> }))
vi.mock("@/api/inventory/stock", () => ({ getStockSummary: vi.fn(), listStockLevels: vi.fn() }))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn() }))
vi.mock("@/api/insight/salesSummary", () => ({ getDailySales: vi.fn() }))
vi.mock("@/api/sales/orders", () => ({ getOrdersSummary: vi.fn(), listOrders: vi.fn() }))

import { OverviewPage } from "./OverviewPage"

const row = (branchId: string, variantId: string, available: number, minQuantity: number | null) => ({
  branchId,
  variantId,
  sku: variantId.toUpperCase(),
  name: `Hàng ${variantId}`,
  variantLabel: null,
  available,
  minQuantity,
  level: available <= 0 ? "out_of_stock" : minQuantity !== null && available < minQuantity ? "below_min" : "ok"
})

type Row = ReturnType<typeof row>
const pageOf = (data: Row[], totalPages = 1) => ({ data, pagination: { currentPage: 1, totalPages, totalRecords: data.length } })

function stock(rows: Row[]) {
  vi.mocked(stockApi.listStockLevels).mockImplementation((async (_branch: unknown, params: { level?: string } = {}) =>
    pageOf(rows.filter((r) => !params.level || r.level === params.level))) as never)
}
function branches(...names: string[]) {
  vi.mocked(branchApi.listBranches).mockResolvedValue({ data: names.map((name, i) => ({ id: `b${i + 1}`, name })) } as never)
}

async function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <OverviewPage />
    </QueryClientProvider>
  )
  await waitFor(() => expect(screen.queryAllByRole("status", { name: "Đang tải" })).toHaveLength(0))
}

describe("dashboard stock alerts", () => {
  beforeEach(() => {
    useStoreAuth.setState({
      tokens: { userId: "u", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
    })
    vi.mocked(salesApi.getDailySales).mockResolvedValue({ data: [], totals: { orderCount: 0, revenue: 0 } } as never)
    vi.mocked(stockApi.getStockSummary).mockResolvedValue({ belowMinCount: 1, outOfStockCount: 1 } as never)
    vi.mocked(ordersApi.getOrdersSummary).mockResolvedValue({ needsAction: { total: 0 } } as never)
    vi.mocked(ordersApi.listOrders).mockResolvedValue({ data: [], pagination: { totalRecords: 0 } } as never)
    branches("Chi nhánh chính")
    stock([])
  })
  afterEach(() => {
    vi.resetAllMocks()
    useStoreAuth.setState({ tokens: null })
  })

  it("lists a product once, naming each affected branch and its quantity", async () => {
    branches("Chi nhánh chính", "Chi nhánh Q1")
    stock([row("b2", "phin", 0, null), row("b1", "phin", 4, 5)])
    await renderPage()
    expect(screen.getAllByText("Hàng phin")).toHaveLength(1)
    const item = screen.getByTestId("alert-phin")
    expect(within(item).getByTestId("alert-phin-b2").textContent).toBe("Chi nhánh Q1Hết hàng")
    expect(within(item).getByTestId("alert-phin-b1").textContent).toBe("Chi nhánh chínhđịnh mức 5Còn 4")
    // the KPI counts branch × SKU, and says so
    expect(screen.getByText("Cảnh báo tồn theo chi nhánh")).toBeTruthy()
  })

  it("hides branch names with one branch, and shows a minimum only when one is set", async () => {
    stock([row("b1", "a", 0, null), row("b1", "b", 2, 3)])
    await renderPage()
    expect(screen.getByTestId("alert-a").textContent).toBe("Hàng aSKU: AHết hàng")
    expect(screen.getByTestId("alert-b").textContent).toBe("Hàng bSKU: B · Định mức: 3Còn 2")
    expect(screen.queryByText("Chi nhánh chính")).toBeNull()
    expect(screen.getByText("SKU chạm ngưỡng / hết tồn")).toBeTruthy()
  })

  it("does not invent a minimum of 10: stock the API calls ok is not an alert", async () => {
    stock([row("b1", "c", 6, null)])
    await renderPage()
    expect(screen.queryByText("Hàng c")).toBeNull()
  })

  it("asks the API for alert rows by level, and fetches every branch of the shown products when a level overflows a page", async () => {
    branches("Chi nhánh chính", "Chi nhánh Q1")
    vi.mocked(stockApi.listStockLevels).mockImplementation((async (_b: unknown, params: { level?: string; variantIds?: string }) => {
      if (params.level !== "out_of_stock") return pageOf([])
      return params.variantIds ? pageOf([row("b1", "a", 0, null), row("b2", "a", 0, null)]) : pageOf([row("b1", "a", 0, null)], 2)
    }) as never)
    await renderPage()
    expect(stockApi.listStockLevels).toHaveBeenCalledWith(undefined, { level: "out_of_stock", sort: "available" })
    expect(stockApi.listStockLevels).toHaveBeenCalledWith(undefined, { level: "below_min", sort: "available" })
    expect(screen.getByTestId("alert-a-b2")).toBeTruthy()
  })

  it("shows errors as errors, never zeros or an 'all clear'", async () => {
    const fail = () => Promise.reject(new Error("boom"))
    vi.mocked(salesApi.getDailySales).mockImplementation(fail)
    vi.mocked(stockApi.getStockSummary).mockImplementation(fail)
    vi.mocked(stockApi.listStockLevels).mockImplementation(fail)
    vi.mocked(ordersApi.getOrdersSummary).mockImplementation(fail)
    vi.mocked(ordersApi.listOrders).mockImplementation(fail)
    await renderPage()
    expect(screen.getByText("Không tải được cảnh báo tồn kho.")).toBeTruthy()
    expect(screen.getByText("Không tải được dữ liệu doanh thu.")).toBeTruthy()
    expect(screen.getAllByText("—")).toHaveLength(4)
    expect(screen.queryByText(/Tất cả mặt hàng đều đạt/)).toBeNull()
    expect(screen.queryByText("0 ₫")).toBeNull()
    expect(screen.queryByText("Đủ định mức")).toBeNull()
    expect(screen.queryByText("Vận hành ổn định")).toBeNull()
    expect(screen.queryByText(/0 đơn/)).toBeNull()
  })
})
