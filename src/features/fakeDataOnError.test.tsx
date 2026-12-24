import { cleanup, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { SettingsPage } from "./settings/SettingsPage"
import { SubscriptionPlans } from "./settings/SubscriptionPlans"
import { StaffPage } from "./staff/StaffPage"

// every request fails: nothing on screen may come from the demo data
vi.mock("@/api/platform/tenant", () => ({
  getCurrentTenant: () => Promise.reject(new Error("down")),
  updateCurrentTenant: vi.fn()
}))
vi.mock("@/api/platform/branches", () => ({
  listBranches: () => Promise.reject(new Error("down")),
  createBranch: vi.fn(),
  updateBranch: vi.fn(),
  deleteBranch: vi.fn()
}))
vi.mock("@/api/platform/roles", () => ({ listRoles: () => Promise.reject(new Error("down")) }))
vi.mock("@/api/platform/members", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listMembers: () => Promise.reject(new Error("down")),
  getMemberSummary: () => Promise.reject(new Error("down"))
}))
vi.mock("@/api/platform/subscription", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listStorePlans: () => Promise.reject(new Error("down")),
  getCurrentSubscription: () => Promise.reject(new Error("down"))
}))
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouterState: () => null,
  Link: () => null
}))

const renderWithClient = (ui: ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>
  )

describe("a failed request never shows demo data", () => {
  beforeEach(() => {
    useStoreAuth.setState({
      tokens: { userId: "u1", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
    })
  })
  afterEach(cleanup)

  it("settings: errors instead of a sample store and branches", async () => {
    renderWithClient(<SettingsPage />)
    expect(await screen.findByText("Không thể tải thông tin cửa hàng.")).toBeTruthy()
    expect(await screen.findByText("Không thể tải danh sách chi nhánh.")).toBeTruthy()
    expect(document.body.textContent).not.toContain("Flagship")
  })

  it("subscription: an error instead of a sample Pro plan", async () => {
    renderWithClient(<SubscriptionPlans />)
    expect(await screen.findByText(/Không thể tải gói dịch vụ/)).toBeTruthy()
    expect(screen.queryByText(/Đang dùng:/)).toBeNull()
  })

  it("staff: an error instead of sample members", async () => {
    renderWithClient(<StaffPage />)
    expect(await screen.findByText("Không thể tải danh sách thành viên.")).toBeTruthy()
    expect(document.body.textContent).not.toContain("Nguyễn Văn An")
    expect(screen.getAllByText("—")).toHaveLength(4)
  })
})
