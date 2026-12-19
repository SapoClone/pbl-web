import { axiosClient, gatewayClient } from "@/api/axios"
import { allAdminPages, type AdminList } from "./contracts"
import type {
  AdminAuditLog, AdminAuditQuery, AdminDashboard, AdminIntegration,
  AdminIntegrationDetail, AdminIntegrationQuery, AdminNotification,
  AdminNotificationQuery, AdminPaginatedResponse, AdminSupportSession,
  AdminSupportSessionStart, AnnouncementAudience, CreateNotificationInput
} from "./types"

const insight = "/insight/api/v1/admin"
const integration = "/integration/api/v1/admin"
export const adminDateTime = (value?: string | null) => value
  ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—"
export const vietnamDay = (date: Date) => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
}).format(date)
const compact = (params: Record<string, unknown>) => Object.fromEntries(
  Object.entries(params).filter(([, value]) => value !== undefined && value !== "")
)
const pageResult = <T, U>(response: AdminList<T>, map: (row: T) => U, page: number, pageSize: number): AdminPaginatedResponse<U> => ({
  items: response.data.map(map), total: response.pagination?.totalRecords ?? response.data.length,
  page: response.pagination?.currentPage ?? page, pageSize
})

export const connectionStatuses: Record<string, string> = {
  pending_auth: "Chờ xác thực", connected: "Đã kết nối", degraded: "Kết nối suy giảm",
  token_expired: "Token hết hạn", reauth_required: "Xác thực lại", paused: "Tạm dừng", disconnected: "Đã ngắt kết nối"
}
export const syncStatuses: Record<string, string> = {
  pending: "Đang chờ", running: "Đang chạy", retry_scheduled: "Chờ thử lại", completed: "Thành công",
  failed_permanent: "Thất bại", cancelled: "Đã hủy", needs_review: "Cần kiểm tra", dead_lettered: "Đã chuyển hàng đợi lỗi"
}
export const webhookStatuses: Record<string, string> = {
  received: "Đã nhận", validated: "Đã xác thực", processing: "Đang xử lý", processed: "Đã xử lý",
  needs_review: "Cần kiểm tra", retry_pending: "Chờ thử lại", dead_lettered: "Đã chuyển hàng đợi lỗi"
}
export const auditActionLabels: Record<string, string> = {
  "tenant.updated": "Cập nhật doanh nghiệp", "tenant.created": "Tạo doanh nghiệp",
  "tenant.status_changed": "Đổi trạng thái doanh nghiệp", "subscription.plan_changed": "Đổi gói thuê bao",
  "account.sessions_revoked": "Thu hồi phiên đăng nhập", "settings.changed": "Đổi cấu hình hệ thống",
  "admin.created": "Tạo quản trị viên", "admin.updated": "Cập nhật quản trị viên",
  "support_session.started": "Bắt đầu hỗ trợ", "support_session.ended": "Kết thúc hỗ trợ",
  "announcement.sent": "Gửi thông báo", "announcement.scheduled": "Lên lịch thông báo",
  "announcement.cancelled": "Hủy lịch thông báo", "integration.disconnected": "Ngắt kết nối tích hợp",
  "plan.updated": "Cập nhật gói", "account.logged_in": "Đăng nhập", "order.completed": "Hoàn thành đơn hàng",
  "purchase_order.approved": "Duyệt đơn nhập hàng"
}
type Connection = {
  id: string; code: string; tenant: { id: string; name: string | null }; branch: { id: string; name: string | null } | null
  provider: string; shopId: string; shopName: string; status: string; lastSyncAt: string | null
  scopes?: string[]; tokenExpiresAt?: string | null; connectedAt?: string
  lastErrorMessage?: string | null
  stats?: { mappedSkus: number; totalSkus: number; jobsToday: number; jobsFailedToday: number }
}
export type SyncHistoryRow = {
  id: string; code: string; connectionId: string; jobType: string; status: string
  attemptCount: number; errorCode: string | null; errorMessage: string | null
  startedAt: string; createdAt: string; finishedAt: string | null
}
export type WebhookRow = {
  id: string; connectionId: string; provider: string; eventType: string; externalEventId: string | null
  status: string; errorMessage: string | null; receivedAt: string
}
const connectionRow = (row: Connection): AdminIntegration => ({
  id: row.id, business: row.tenant.name ?? row.tenant.id, branch: row.branch?.name ?? row.branch?.id ?? "—",
  channel: row.provider === "shopee" ? "Shopee" : row.provider === "lazada" ? "Lazada" : row.provider,
  environment: "—", status: connectionStatuses[row.status] ?? row.status, statusCode: row.status,
  lastSync: adminDateTime(row.lastSyncAt)
})
type Announcement = {
  id: string; title: string; content: string; type: string; audience: AnnouncementAudience
  status: string; createdAt: string; scheduledAt: string | null; sentAt: string | null; recipientCount: number
}
const notificationTypes: Record<string, string> = { maintenance: "Bảo trì", update: "Cập nhật", guide: "Hướng dẫn" }
const notificationStatuses: Record<string, string> = { draft: "Bản nháp", scheduled: "Đã lên lịch", sent: "Đã gửi" }
const codeFor = (labels: Record<string, string>, label?: string) => Object.keys(labels).find((key) => labels[key] === label) ?? label
export const announcementRow = (row: Announcement): AdminNotification => ({
  id: row.id, title: row.title, content: row.content,
  type: notificationTypes[row.type] ?? row.type, status: notificationStatuses[row.status] ?? row.status,
  audienceConfig: row.audience, scheduledAt: row.scheduledAt, recipientCount: row.recipientCount,
  audience: row.audience.type === "all" ? "Toàn bộ doanh nghiệp"
    : row.audience.type === "plan" ? `Theo gói · ${row.audience.planCodes.join(", ")}`
      : row.audience.type === "tenants" ? `${row.audience.tenantIds.length} doanh nghiệp`
        : `Theo kênh · ${row.audience.providers.join(", ")}`,
  sentAt: adminDateTime(row.sentAt ?? row.scheduledAt ?? row.createdAt)
})
type Overview = {
  tenants: { total: number; active: number; newInRange: number }; subscriptions: { expiringSoon: number }
  plans: { inUse: number }; transactions: { count: number; previousCount: number; changePct: number | null }
}
type Watch = {
  kind: string; tenantId: string; tenantName: string | null; severity: "warning" | "critical"
  link: { type: string; id: string }; expiresAt?: string; key?: string; used?: number; limit?: number
}
type Audit = {
  id: string; occurredAt: string; actor: { type: string; id: string | null; name: string | null }
  scope: { type: string; tenantId: string | null; tenantName: string | null }; action: string
  target: { type: string | null; id: string | null; name: string | null }; result: string
  errorCode: string | null; errorMessage: string | null
}

export const adminLiveApi = {
  async dashboard(params: { from?: string; to?: string } = {}): Promise<AdminDashboard> {
    const [{ data: overview }, { data: daily }, { data: watch }] = await Promise.all([
      gatewayClient.get<Overview>(`${insight}/overview`, { params }),
      gatewayClient.get<{ data: { date: string; orderCount: number; revenue: number }[] }>(`${insight}/transactions/daily`, { params }),
      gatewayClient.get<{ data: Watch[] }>(`${insight}/watchlist`, { params: { limit: 50 } })
    ])
    return {
      metrics: [
        { label: "Doanh nghiệp hoạt động", value: `${overview.tenants.active} / ${overview.tenants.total}`, change: `${overview.tenants.newInRange} doanh nghiệp mới trong kỳ` },
        { label: "Thuê bao sắp hết hạn", value: String(overview.subscriptions.expiringSoon), change: "Trong 7 ngày, gồm thời gian gia hạn" },
        { label: "Gói dịch vụ", value: String(overview.plans.inUse), change: "Đang được sử dụng" },
        { label: "Giao dịch hoàn thành", value: overview.transactions.count.toLocaleString("vi-VN"), change: overview.transactions.changePct === null ? "Chưa có dữ liệu so sánh kỳ trước" : `${overview.transactions.changePct > 0 ? "+" : ""}${overview.transactions.changePct}% so với kỳ trước` }
      ],
      transactionBars: daily.data.map((row) => row.orderCount), dailyTransactions: daily.data, services: [],
      attention: watch.data.map((row) => ({
        subject: row.tenantName ?? row.tenantId, severity: row.severity,
        description: row.kind === "subscription_expiring" ? `Thuê bao hết hạn: ${adminDateTime(row.expiresAt)}`
          : `${({ branches: "Chi nhánh", products: "Sản phẩm", storage_mb: "Lưu trữ (MB)" } as Record<string, string>)[row.key ?? ""] ?? row.key}: ${row.used}/${row.limit}`,
        status: row.severity === "critical" ? "Cần xử lý" : "Cần theo dõi", target: "business-detail" as const,
        href: row.link.type === "subscription" ? `/admin/subscription-detail?subscriptionId=${encodeURIComponent(row.link.id)}`
          : `/admin/business-detail?businessId=${encodeURIComponent(row.tenantId)}`
      }))
    }
  },
  async integrations(params: AdminIntegrationQuery = {}) {
    const page = params.page ?? 1, pageSize = params.pageSize ?? 4
    const { data } = await gatewayClient.get<AdminList<Connection>>(`${integration}/connections`, { params: compact({
      q: params.search, provider: params.channel?.toLowerCase(), status: codeFor(connectionStatuses, params.status), page, limit: pageSize, order: "DESC"
    }) })
    return pageResult(data, connectionRow, page, pageSize)
  },
  async allIntegrations() {
    const rows = await allAdminPages<Connection>(async (page) => (await gatewayClient.get<AdminList<Connection>>(
      `${integration}/connections`, { params: { page, limit: 100, order: "DESC" } }
    )).data)
    return rows.map(connectionRow)
  },
  async integrationDetail(id: string): Promise<AdminIntegrationDetail> {
    const { data: row } = await gatewayClient.get<Connection>(`${integration}/connections/${encodeURIComponent(id)}`)
    return {
      ...connectionRow(row), endpoint: "", shopName: row.shopName, shopId: row.shopId,
      internalBranch: row.branch?.name ?? row.branch?.id ?? "—", scopes: row.scopes ?? [],
      tokenStatus: row.tokenExpiresAt ? (new Date(row.tokenExpiresAt).getTime() <= Date.now() ? "Đã hết hạn" : "Còn hạn") : "Chưa có thông tin",
      tokenExpiresAt: adminDateTime(row.tokenExpiresAt), connectedAt: adminDateTime(row.connectedAt),
      inventorySync: "—", priceSync: "—", orderPolling: "—", syncLogs: [], webhooks: [],
      stats: row.stats, lastErrorMessage: row.lastErrorMessage
    }
  },
  async syncHistory(params: { connectionId?: string; page?: number; pageSize?: number } = {}) {
    const page = params.page ?? 1, pageSize = params.pageSize ?? 10
    const { data } = await gatewayClient.get<AdminList<SyncHistoryRow>>(`${integration}/sync-history`, {
      params: compact({ connectionId: params.connectionId, page, limit: pageSize, order: "DESC" })
    })
    return pageResult(data, (row) => row, page, pageSize)
  },
  async webhooks(params: { connectionId?: string; page?: number; pageSize?: number } = {}) {
    const page = params.page ?? 1, pageSize = params.pageSize ?? 10
    const { data } = await gatewayClient.get<AdminList<WebhookRow>>(`${integration}/webhook-events`, {
      params: compact({ connectionId: params.connectionId, page, limit: pageSize, order: "DESC" })
    })
    return pageResult(data, (row) => row, page, pageSize)
  },
  async checkConnection(id: string) {
    return (await gatewayClient.post<{ status: string; checkedAt: string; message: string }>(`${integration}/connections/${encodeURIComponent(id)}/check`)).data
  },
  async disconnect(id: string, reason: string, key: string): Promise<void> {
    await gatewayClient.post(`${integration}/connections/${encodeURIComponent(id)}/disconnect`, { reason }, { headers: { "Idempotency-Key": key } })
  },
  async audit(params: AdminAuditQuery = {}): Promise<AdminPaginatedResponse<AdminAuditLog>> {
    const page = params.page ?? 1, pageSize = params.pageSize ?? 6
    const { data } = await gatewayClient.get<AdminList<Audit>>(`${insight}/audit-logs`, { params: compact({
      q: params.search, scope: params.scope === "Nền tảng" ? "platform" : params.scope,
      tenantId: params.tenantId, actorId: params.actorId, action: params.action, from: params.from, to: params.to,
      result: params.result === "Thành công" ? "success" : params.result === "Thất bại" ? "failed" : params.result,
      page, limit: pageSize, order: "DESC"
    }) })
    return pageResult(data, (row) => ({
      id: row.id, time: adminDateTime(row.occurredAt),
      actor: row.actor.name ?? (row.actor.type === "system" ? "Hệ thống" : row.actor.id ?? "Quản trị viên"),
      scope: row.scope.type === "platform" ? "Nền tảng" : row.scope.tenantName ?? row.scope.tenantId ?? "Doanh nghiệp",
      action: auditActionLabels[row.action] ?? row.action, target: row.target.name ?? row.target.id ?? row.target.type ?? "—",
      result: row.result === "success" ? "Thành công" : "Thất bại"
    }), page, pageSize)
  },
  async auditActions() { return (await gatewayClient.get<{ data: string[] }>(`${insight}/audit-logs/actions`)).data.data },
  async notifications(params: AdminNotificationQuery = {}) {
    const page = params.page ?? 1, pageSize = params.pageSize ?? 6
    const to = vietnamDay(new Date())
    const days = params.time === "today" ? 0 : params.time === "7d" ? 6 : 29
    const from = vietnamDay(new Date(Date.now() - days * 86400000))
    const { data } = await gatewayClient.get<AdminList<Announcement>>(`${insight}/announcements`, { params: compact({
      q: params.search, type: codeFor(notificationTypes, params.type), status: codeFor(notificationStatuses, params.status),
      ...(params.time && params.time !== "all" ? { from, to } : {}), page, limit: pageSize, order: "desc"
    }) })
    return pageResult(data, announcementRow, page, pageSize)
  },
  async allNotifications() {
    return (await allAdminPages<Announcement>(async (page) => (await gatewayClient.get<AdminList<Announcement>>(
      `${insight}/announcements`, { params: { page, limit: 100, order: "desc" } }
    )).data)).map(announcementRow)
  },
  async notification(id: string) {
    return announcementRow((await gatewayClient.get<Announcement>(`${insight}/announcements/${encodeURIComponent(id)}`)).data)
  },
  async saveNotification(input: CreateNotificationInput, id?: string): Promise<AdminNotification> {
    const audience = input.audienceConfig ?? (input.audience === "plan" ? { type: "plan", planCodes: [input.plan!] } : { type: "all" })
    const body = { title: input.title, content: input.content, type: codeFor(notificationTypes, input.type), audience,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt).toISOString() : null }
    const { data } = id
      ? await gatewayClient.patch<Announcement>(`${insight}/announcements/${encodeURIComponent(id)}`, body)
      : await gatewayClient.post<Announcement>(`${insight}/announcements`, body)
    return announcementRow(data)
  },
  async sendNotification(id: string, scheduledAt?: string): Promise<void> {
    await gatewayClient.post(`${insight}/announcements/${encodeURIComponent(id)}/send`, { scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null })
  },
  async cancelNotification(id: string): Promise<void> { await gatewayClient.post(`${insight}/announcements/${encodeURIComponent(id)}/cancel`) },
  async deleteNotification(id: string): Promise<void> { await gatewayClient.delete(`${insight}/announcements/${encodeURIComponent(id)}`) },
  async audiencePreview(audience: AnnouncementAudience) {
    return (await gatewayClient.post<{ tenantCount: number }>(`${insight}/announcements/audience-preview`, { audience })).data.tenantCount
  },
  async supportSessions(params: { page?: number; pageSize?: number; tenantId?: string; status?: string } = {}) {
    const page = params.page ?? 1, pageSize = params.pageSize ?? 6
    const { data } = await axiosClient.get<AdminList<AdminSupportSession>>("/admin/support-sessions", {
      params: compact({ page, limit: pageSize, tenantId: params.tenantId, status: params.status, order: "DESC" })
    })
    return pageResult(data, (row) => row, page, pageSize)
  },
  async startSupport(input: { tenantId: string; reason: string }, key: string) {
    return (await axiosClient.post<AdminSupportSessionStart>("/admin/support-sessions", input, { headers: { "Idempotency-Key": key } })).data
  },
  async endSupport(id: string): Promise<void> { await axiosClient.post(`/admin/support-sessions/${encodeURIComponent(id)}/end`) }
}
