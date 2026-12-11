import { adminApi } from "./adminApi"
import { axiosClient } from "@/api/axios"

vi.mock("@/config/env-config", () => ({ USE_MOCK_ADMIN: false }))
vi.mock("@/api/axios", () => ({ axiosClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))

const plan = {
  id: "plan-uuid", code: "pro", name: "Chuyên nghiệp", priceMonthly: 599000,
  description: "Pro plan", status: "hidden", quotas: { branches: 3, users: 20, products: 1000, storageGb: 0.5 }
}
const subscription = {
  id: "subscription-uuid", code: "SUB00001", tenant: { id: "tenant-uuid", code: "TH00001", name: "Mộc Store" },
  plan: { code: "pro", name: "Chuyên nghiệp", priceMonthly: 599000 }, billingCycle: "monthly",
  startedAt: "2026-10-01T00:00:00Z", expiresAt: "2026-12-01T16:59:59Z", status: "active", isExpiringSoon: true
}
const account = {
  id: "account-uuid", name: "Minh Anh", email: "owner@example.com", status: "active", lastLoginAt: null,
  memberships: [{ tenantId: "tenant-uuid", tenantName: "Mộc Store", role: "owner" }]
}

describe("admin API gateway contracts", () => {
  beforeEach(() => { vi.resetAllMocks() })

  it("reads the plans data envelope and preserves UUID, status, price and decimal storage", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({ data: { data: [plan] } })
    expect(await adminApi.getPlans()).toEqual([expect.objectContaining({
      id: "plan-uuid", code: "pro", status: "hidden", priceMonthly: 599000, limits: expect.arrayContaining(["0.5 GB lưu trữ"])
    })])
  })

  it("updates a plan by UUID and sends quotas and price in the backend shape", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({ data: { data: [plan] } })
    await adminApi.updatePlan("Chuyên nghiệp", { name: "Pro", priceMonthly: 699000, storageGb: 0.5, maxUsers: 30, status: "hidden" })
    expect(axiosClient.patch).toHaveBeenCalledWith("/admin/plans/plan-uuid", expect.objectContaining({
      priceMonthly: 699000, status: "hidden", quotas: expect.objectContaining({ storageGb: 0.5, users: 30 })
    }))
  })

  it("maps nested subscription rows and translates the expiring filter", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({ data: { data: [subscription], pagination: { currentPage: 2, totalRecords: 15 } } })
    const result = await adminApi.getSubscriptionsPage({ status: "Sắp hết hạn", plan: "Pro", page: 2, pageSize: 7 })
    expect(axiosClient.get).toHaveBeenCalledWith("/admin/subscriptions", { params: { planCode: "pro", isExpiringSoon: true, page: 2, limit: 7 } })
    expect(result).toMatchObject({ total: 15, page: 2, items: [{ id: "subscription-uuid", business: "Mộc Store", plan: "Chuyên nghiệp", status: "Sắp hết hạn" }] })
  })

  it("maps subscription details and event history", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({ data: { ...subscription, history: [{
      createdAt: "2026-10-01T00:00:00Z", eventType: "plan_changed", planCode: "pro",
      effectiveUntil: "2026-12-01", actor: { type: "platform_admin", name: "Admin" }
    }] } })
    expect(await adminApi.getSubscriptionDetail(subscription.id)).toMatchObject({
      businessId: "tenant-uuid", plan: "Chuyên nghiệp", history: [{ event: "Đổi gói", actor: "Admin", plan: "pro" }]
    })
  })

  it("maps usage resource objects, including a zero limit with nonzero usage", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({ data: { data: [{ tenant: { id: "tenant-uuid", name: "Mộc Store" }, plan: { code: "pro" },
      branches: { used: 1, limit: 3 }, users: { used: 4, limit: 20 }, products: { used: 1, limit: 0 }, storageGb: { used: 0.25, limit: 0.5 }, warning: "at_limit"
    }] } })
    const [usage] = await adminApi.getLimits()
    expect(usage).toMatchObject({ branches: "1/3", users: "4/20", storage: "0.25/0.5 GB", alert: "Vượt hạn mức" })
    expect(usage.detail[2].percent).toBe(100)
  })

  it("uses memberships and account UUID for user rows, and translates filters", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({ data: { data: [account] } })
    const result = await adminApi.getUsers({ role: "Chủ cửa hàng", status: "Đang khóa" })
    expect(result.items[0]).toMatchObject({ id: "account-uuid", email: "owner@example.com", businessId: "tenant-uuid", organization: "Mộc Store", role: "Chủ cửa hàng" })
    expect(axiosClient.get).toHaveBeenCalledWith("/admin/accounts", { params: { role: "owner", status: "disabled", page: 1, limit: 7 } })
  })

  it("propagates account list errors without inventing a tenant-id account", async () => {
    vi.mocked(axiosClient.get).mockRejectedValue(new Error("Forbidden"))
    await expect(adminApi.getBusinessUsers("tenant-uuid")).rejects.toThrow("Forbidden")
    expect(axiosClient.get).toHaveBeenCalledTimes(1)
  })

  it("shows masked phone and treats every returned live session as active", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { ...account, phoneMasked: "090 •••• •• 67" } })
      .mockResolvedValueOnce({ data: { data: [{ sessionId: "session-uuid", device: "Chrome", ip: "127.0.0.1", lastUsedAt: "2026-11-01T00:00:00Z" }] } })
    expect(await adminApi.getUserDetail(account.id)).toMatchObject({ phone: "090 •••• •• 67", sessions: [{ status: "Đang hoạt động" }] })
    expect(axiosClient.get).toHaveBeenNthCalledWith(1, "/admin/accounts/account-uuid")
  })

  it("loads every tenant page instead of truncating at 100", async () => {
    const tenant = { id: "tenant-uuid", name: "Mộc Store", subdomain: "moc", status: "active", branches: { used: 3 } }
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { data: [tenant], pagination: { currentPage: 1, totalRecords: 2, totalPages: 2 } } })
      .mockResolvedValueOnce({ data: { data: [{ ...tenant, id: "tenant-2" }], pagination: { currentPage: 2, totalRecords: 2, totalPages: 2 } } })
    const rows = await adminApi.getBusinesses()
    expect(rows).toHaveLength(2)
    expect(rows[0].users).toBeUndefined()
    expect(axiosClient.get).toHaveBeenLastCalledWith("/admin/tenants", expect.objectContaining({ params: expect.objectContaining({ page: 2, limit: 100 }) }))
  })

  it("checks quotas before changing plans and blocks a denied change", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({ data: { data: [plan] } })
    vi.mocked(axiosClient.post).mockResolvedValue({ data: { allowed: false, blockingReason: "Vượt số người dùng" } })
    await expect(adminApi.changeSubscriptionPlan(subscription.id, { businessId: "tenant-uuid", plan: "Chuyên nghiệp", startsAt: "2026-11-01", endsAt: "2026-12-01" })).rejects.toThrow("Vượt số người dùng")
    expect(axiosClient.post).toHaveBeenCalledTimes(1)
    expect(axiosClient.post).toHaveBeenCalledWith("/admin/subscriptions/change-plan/check", { tenantId: "tenant-uuid", planCode: "pro", effectiveFrom: "2026-11-01", expiresAt: "2026-12-01" })
  })
})
