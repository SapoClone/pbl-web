import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as reports from "@/api/insight/reports"
import { listWarehouses } from "@/api/inventory/warehouses"
import { listBranches } from "@/api/platform/branches"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { ReportsPage } from "./ReportsPage"

vi.mock("@/api/insight/reports")
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn() }))
vi.mock("@/api/inventory/warehouses", () => ({ listWarehouses: vi.fn() }))

const row = (branchId: string, netSalesRevenue: number, grossProfit: number, completedOrderCount: number, extra = {}) => ({
  branchId, gmv: netSalesRevenue, grossSalesRevenue: netSalesRevenue, discountTotal: 0, returnsAmount: 0,
  netSalesRevenue, netCogsAmount: netSalesRevenue - grossProfit, grossProfit,
  grossMarginPct: ((grossProfit / netSalesRevenue) * 100).toFixed(2),
  orderCount: completedOrderCount, completedOrderCount, aov: netSalesRevenue / completedOrderCount, ...extra
})
const branch = (id: string, name: string) => ({ id, name, status: "active" })

const renderTab = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ReportsPage requestedTab="branches" />
    </QueryClientProvider>
  )
const bodyRows = async () => {
  const table = await screen.findByRole("table", { name: "Xếp hạng chi nhánh" })
  return within(table).getAllByRole("row").slice(1).map((r) => r.textContent ?? "")
}

describe("ReportsPage, branch comparison tab", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    useStoreAuth.setState({
      tokens: { userId: "u1", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
    })
    vi.mocked(listWarehouses).mockResolvedValue([])
    vi.mocked(reports.getSalesByChannelReport).mockResolvedValue({ data: [] } as never)
    vi.mocked(reports.getRevenueTrendReport).mockResolvedValue([])
    vi.mocked(listBranches).mockResolvedValue({
      data: [branch("b1", "Quận 1"), branch("b2", "Hà Nội"), branch("b3", "Đà Nẵng")]
    } as never)
    vi.mocked(reports.getBranchComparisonReport).mockResolvedValue({
      branches: [row("b1", 750_000, 150_000, 3, { isProfitProvisional: true }), row("b2", 250_000, 200_000, 5)]
    } as never)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.resetAllMocks()
  })

  it("ranks every branch, with dashes instead of made-up ratios for one without sales", async () => {
    renderTab()
    const rows = await bodyRows()
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatch(/Quận 1.*750\.000đ.*Tạm tính/)
    expect(rows[1]).toMatch(/Hà Nội.*250\.000đ/)
    expect(rows[1]).not.toContain("Tạm tính")
    expect(rows[2]).toMatch(/Đà Nẵng.*0đ.*—/)
  })

  it("re-ranks when another measure is chosen", async () => {
    renderTab()
    await bodyRows()
    fireEvent.click(screen.getByRole("button", { name: "Lợi nhuận gộp" }))
    expect((await bodyRows())[0]).toContain("Hà Nội")
  })

  it("always compares the whole chain, so it offers no branch filter", async () => {
    renderTab()
    await bodyRows()
    expect(screen.queryByLabelText("Chọn chi nhánh báo cáo")).toBeNull()
  })

  it("still ranks by short id when branch names cannot be loaded", async () => {
    vi.mocked(listBranches).mockRejectedValue(new Error("down"))
    renderTab()
    const rows = await bodyRows()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain("Chi nhánh b1")
  })

  it("says so when there is only one branch", async () => {
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("b1", "Quận 1")] } as never)
    vi.mocked(reports.getBranchComparisonReport).mockResolvedValue({ branches: [row("b1", 750_000, 150_000, 3)] } as never)
    renderTab()
    expect(await screen.findByText(/chỉ có một chi nhánh/i)).toBeTruthy()
  })

  it("shows the error, not zeros, when the report fails", async () => {
    vi.mocked(reports.getBranchComparisonReport).mockRejectedValue(new Error("Lỗi máy chủ"))
    renderTab()
    expect(await screen.findByText("Lỗi máy chủ")).toBeTruthy()
    expect(screen.queryByRole("table", { name: "Xếp hạng chi nhánh" })).toBeNull()
  })
})
