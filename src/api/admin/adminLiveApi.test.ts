import { adminApi } from "./adminApi"
import { adminLiveApi } from "./adminLiveApi"
import { axiosClient, gatewayClient } from "@/api/axios"

vi.mock("@/config/env-config", () => ({ USE_MOCK_ADMIN: false }))
vi.mock("@/api/axios", () => ({
  axiosClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
  gatewayClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}))
const announcement = {
  id: "announcement-1", title: "Bảo trì", content: "Nội dung", type: "maintenance",
  audience: { type: "plan", planCodes: ["pro", "basic"] }, status: "draft",
  createdAt: "2026-11-29T01:00:00Z", scheduledAt: null, sentAt: null, recipientCount: 0
}
const pagination = { currentPage: 2, totalRecords: 9, totalPages: 2 }

describe("new admin service contracts", () => {
  beforeEach(() => { vi.resetAllMocks() })

  it("loads dashboard from insight, preserves daily zero counts and maps watchlist destinations", async () => {
    vi.mocked(gatewayClient.get)
      .mockResolvedValueOnce({ data: { tenants: { active: 2, total: 3, newInRange: 1 }, subscriptions: { expiringSoon: 1 }, plans: { inUse: 2 }, transactions: { count: 12, previousCount: 0, changePct: null } } })
      .mockResolvedValueOnce({ data: { data: [{ date: "2026-11-28", orderCount: 0, revenue: 0 }, { date: "2026-11-29", orderCount: 12, revenue: 200000 }] } })
      .mockResolvedValueOnce({ data: { data: [
        { kind: "subscription_expiring", tenantId: "tenant-1", tenantName: null, severity: "critical", link: { type: "subscription", id: "sub-1" }, expiresAt: "2026-11-29T00:00:00Z" },
        { kind: "quota_at_limit", tenantId: "tenant-2", tenantName: "Store", severity: "critical", link: { type: "usage", id: "tenant-2" }, key: "products", used: 100, limit: 100 }
      ] } })
    const result = await adminApi.getDashboard({ from: "2026-11-28", to: "2026-11-29" })
    expect(gatewayClient.get).toHaveBeenCalledWith("/insight/api/v1/admin/overview", { params: { from: "2026-11-28", to: "2026-11-29" } })
    expect(result.transactionBars).toEqual([0, 12])
    expect(result.metrics[3].value).toBe("12")
    expect(result.attention[0]).toMatchObject({ subject: "tenant-1", href: "/admin/subscription-detail?subscriptionId=sub-1" })
    expect(result.attention[1].href).toBe("/admin/business-detail?businessId=tenant-2")
    expect(axiosClient.get).not.toHaveBeenCalled()
  })

  it("translates integration filters and nullable projection names", async () => {
    vi.mocked(gatewayClient.get).mockResolvedValue({ data: { data: [{ id: "conn-1", tenant: { id: "tenant-1", name: null }, branch: null, provider: "lazada", shopId: "shop", shopName: "Shop", status: "reauth_required", lastSyncAt: null }], pagination } })
    const result = await adminApi.getIntegrationsPage({ channel: "Lazada", status: "Xác thực lại", search: "Shop", page: 2, pageSize: 6 })
    expect(gatewayClient.get).toHaveBeenCalledWith("/integration/api/v1/admin/connections", { params: { provider: "lazada", status: "reauth_required", q: "Shop", page: 2, limit: 6, order: "DESC" } })
    expect(result).toMatchObject({ page: 2, total: 9, items: [{ business: "tenant-1", channel: "Lazada", lastSync: "—" }] })
  })

  it("reads sync and webhooks from the flat routes with independent pagination", async () => {
    vi.mocked(gatewayClient.get).mockResolvedValue({ data: { data: [], pagination } })
    await adminLiveApi.syncHistory({ connectionId: "conn-1", page: 2, pageSize: 6 })
    await adminLiveApi.webhooks({ connectionId: "conn-1", page: 2, pageSize: 6 })
    expect(gatewayClient.get).toHaveBeenCalledWith("/integration/api/v1/admin/sync-history", { params: { connectionId: "conn-1", page: 2, limit: 6, order: "DESC" } })
    expect(gatewayClient.get).toHaveBeenCalledWith("/integration/api/v1/admin/webhook-events", { params: { connectionId: "conn-1", page: 2, limit: 6, order: "DESC" } })
  })

  it("sends the disconnect reason and idempotency key", async () => {
    await adminLiveApi.disconnect("conn-1", "Ngừng sử dụng", "request-key")
    expect(gatewayClient.post).toHaveBeenCalledWith("/integration/api/v1/admin/connections/conn-1/disconnect", { reason: "Ngừng sử dụng" }, { headers: { "Idempotency-Key": "request-key" } })
  })

  it("maps structured audit data, including a system actor with null name", async () => {
    vi.mocked(gatewayClient.get).mockResolvedValue({ data: { data: [{ id: "log-1", occurredAt: "2026-11-29T00:00:00Z", actor: { type: "system", id: null, name: null }, scope: { type: "platform", tenantId: null, tenantName: null }, action: "announcement.sent", target: { id: "announcement-1", type: "announcement", name: null }, result: "success", errorCode: null, errorMessage: null }], pagination } })
    const result = await adminApi.getAuditLogsPage({ scope: "platform", result: "Thành công", actorId: "actor-1", page: 2 })
    expect(gatewayClient.get).toHaveBeenCalledWith("/insight/api/v1/admin/audit-logs", { params: { scope: "platform", result: "success", actorId: "actor-1", page: 2, limit: 6, order: "DESC" } })
    expect(result.items[0]).toMatchObject({ actor: "Hệ thống", scope: "Nền tảng", action: "Gửi thông báo", target: "announcement-1", result: "Thành công" })
  })

  it("preserves structured notification audiences for editing", async () => {
    vi.mocked(gatewayClient.get).mockResolvedValue({ data: announcement })
    const item = await adminApi.getNotificationDetail("announcement-1")
    expect(item).toMatchObject({ type: "Bảo trì", status: "Bản nháp", audienceConfig: { type: "plan", planCodes: ["pro", "basic"] } })
    expect(gatewayClient.get).toHaveBeenCalledWith("/insight/api/v1/admin/announcements/announcement-1")
  })

  it("uses Vietnam creation-date filters and notification enums", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-11-28T18:00:00Z")) // Vietnam: Nov 29.
    try {
      vi.mocked(gatewayClient.get).mockResolvedValue({ data: { data: [announcement], pagination } })
      await adminApi.getNotificationsPage({ type: "Bảo trì", status: "Bản nháp", time: "7d", page: 2, pageSize: 6 })
      expect(gatewayClient.get).toHaveBeenCalledWith("/insight/api/v1/admin/announcements", { params: { type: "maintenance", status: "draft", from: "2026-11-23", to: "2026-11-29", page: 2, limit: 6, order: "desc" } })
    } finally { vi.useRealTimers() }
  })

  it("saves a draft without sending, then schedules explicitly with an ISO time", async () => {
    vi.mocked(gatewayClient.post).mockResolvedValue({ data: announcement })
    const saved = await adminApi.saveNotificationDraft({ title: "Bảo trì", content: "Nội dung", type: "Bảo trì", audience: "plan", audienceConfig: { type: "plan", planCodes: ["pro"] } })
    expect(gatewayClient.post).toHaveBeenCalledTimes(1)
    expect(gatewayClient.post).toHaveBeenCalledWith("/insight/api/v1/admin/announcements", { title: "Bảo trì", content: "Nội dung", type: "maintenance", audience: { type: "plan", planCodes: ["pro"] }, scheduledAt: null })
    await adminApi.sendNotification(saved.id, "2026-12-01T08:00:00+07:00")
    expect(gatewayClient.post).toHaveBeenLastCalledWith("/insight/api/v1/admin/announcements/announcement-1/send", { scheduledAt: "2026-12-01T01:00:00.000Z" })
  })

  it("updates an existing draft and exposes cancel/delete actions", async () => {
    vi.mocked(gatewayClient.patch).mockResolvedValue({ data: announcement })
    await adminApi.saveNotificationDraft({ title: "Bảo trì", content: "Sửa", type: "Bảo trì", audience: "all" }, "announcement-1")
    expect(gatewayClient.patch).toHaveBeenCalledWith("/insight/api/v1/admin/announcements/announcement-1", expect.objectContaining({ content: "Sửa", audience: { type: "all" } }))
    expect(gatewayClient.post).not.toHaveBeenCalled()
    await adminApi.cancelNotification("announcement-1")
    await adminApi.deleteNotification("announcement-1")
    expect(gatewayClient.post).toHaveBeenCalledWith("/insight/api/v1/admin/announcements/announcement-1/cancel")
    expect(gatewayClient.delete).toHaveBeenCalledWith("/insight/api/v1/admin/announcements/announcement-1")
  })

  it("creates and ends support sessions on platform, passing a stable retry key", async () => {
    vi.mocked(axiosClient.post).mockResolvedValue({ data: { id: "session-1", accessToken: "support-only", expiresAt: "2026-11-29T02:00:00Z" } })
    const session = await adminLiveApi.startSupport({ tenantId: "tenant-1", reason: "Kiểm tra" }, "request-key")
    expect(session.accessToken).toBe("support-only")
    expect(axiosClient.post).toHaveBeenCalledWith("/admin/support-sessions", { tenantId: "tenant-1", reason: "Kiểm tra" }, { headers: { "Idempotency-Key": "request-key" } })
    await adminLiveApi.endSupport(session.id)
    expect(axiosClient.post).toHaveBeenLastCalledWith("/admin/support-sessions/session-1/end")
    expect(gatewayClient.post).not.toHaveBeenCalled()
  })

  it("propagates service failures without replacing them with mock data", async () => {
    vi.mocked(gatewayClient.get).mockRejectedValue(new Error("Forbidden"))
    await expect(adminApi.getNotificationsPage()).rejects.toThrow("Forbidden")
    await expect(adminApi.getIntegrationsPage()).rejects.toThrow("Forbidden")
    await expect(adminApi.getAuditLogsPage()).rejects.toThrow("Forbidden")
  })
})
