import { cleanup, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { listMembers } from "@/api/platform/members"
import { listStaffSales } from "@/api/sales/operations"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { StaffSalesPanel } from "./StaffSalesPanel"

vi.mock("@/api/platform/members", () => ({ listMembers: vi.fn() }))
vi.mock("@/api/sales/operations", () => ({ listStaffSales: vi.fn(), getStaffSalesProducts: vi.fn() }))

const staffId = "a1b2c3d4-0000-4000-8000-000000000001"

const renderPanel = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StaffSalesPanel />
    </QueryClientProvider>
  )

describe("StaffSalesPanel", () => {
  beforeEach(() => {
    useStoreAuth.setState({
      tokens: { userId: "u1", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
    })
    // the shape the sales service really answers with: ids only, plural counter names
    vi.mocked(listStaffSales).mockResolvedValue({
      data: [{ staffId, ordersCount: 3, itemsSold: 7, revenue: 5970000 }]
    } as never)
  })
  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it("shows the member's name and the real order and item counts", async () => {
    vi.mocked(listMembers).mockResolvedValue([{ accountId: staffId, name: "Phạm Quốc Bảo" }] as never)
    renderPanel()
    expect(await screen.findByText("Phạm Quốc Bảo")).toBeTruthy()
    expect(screen.getByText("3 đơn · 7 sản phẩm")).toBeTruthy()
  })

  it("identifies the row by id when names cannot be loaded", async () => {
    vi.mocked(listMembers).mockRejectedValue(new Error("forbidden"))
    renderPanel()
    expect(await screen.findByText("Nhân viên a1b2c3d4")).toBeTruthy()
  })
})
