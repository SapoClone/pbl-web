import { adminLiveApi } from "./adminLiveApi"
import { allAdminPages, adminDate, subscriptionToRow, subscriptionEventToRow, type AdminList, type SubscriptionResponse, type SubscriptionEventResponse } from "./contracts"
import { axiosClient } from "@/api/axios"
import {
  businesses,
  businessDetails,
  dashboard,
  jobs,
  integrations,
  settings,
  auditLogs,
  limits,
  plans,
  services,
  subscriptions,
  userRows
} from "@/admin/admin-mock-data"
import type {
  AdminBusiness,
  AdminAuditLog,
  AdminAuditQuery,
  AdminBusinessDetail,
  AdminBusinessQuery,
  AdminTenantStatus,
  AdminBusinessUsersQuery,
  AdminDashboard,
  ChangeSubscriptionPlanInput,
  CreateBusinessInput,
  CreateNotificationInput,
  CreatePlanInput,
  LockBusinessInput,
  RetryJobInput,
  UpdateBusinessInput,
  UpdatePlanInput,
  AdminJob,
  AdminJobQuery,
  AdminIntegration,
  AdminIntegrationDetail,
  AdminIntegrationQuery,
  AdminLimit,
  AdminLimitQuery,
  AdminNotification,
  AdminNotificationQuery,
  UpdateNotificationInput,
  AdminPaginatedResponse,
  AdminPlan,
  AdminService,
  AdminSettings,
  AdminSubscription,
  AdminSubscriptionQuery,
  AdminSubscriptionDetail,
  AdminSubscriptionHistory,
  RecordSubscriptionPaymentInput,
  AdminJobDetail,
  AdminUser,
  AdminUserActivity,
  AdminUserDetail,
  AdminUserQuery,
  AdminUserSession,
  AdminsQuery,
  CreatePlatformAdminInput,
  PlatformAdmin,
  UpdatePlatformAdminInput,
  ReactivateBusinessInput,
  SubscriptionPlanCheckInput
} from "./types"
import { USE_MOCK_ADMIN } from "@/config/env-config"

const MOCK_DATA_PREFIX = "pbl-admin-mock:"

const defaultPlatformAdmins: PlatformAdmin[] = [
  {
    id: "ADM-0001",
    name: "Super Admin",
    email: "admin@omniretail.vn",
    role: "super_admin",
    status: "active",
    createdAt: "2026-01-15T08:00:00.000Z"
  }
]

function readMockData<T>(key: string, fallback: T): T {
  const stored = localStorage.getItem(`${MOCK_DATA_PREFIX}${key}`)
  if (!stored) return fallback

  try {
    return JSON.parse(stored) as T
  } catch {
    localStorage.removeItem(`${MOCK_DATA_PREFIX}${key}`)
    return fallback
  }
}

function writeMockData<T>(key: string, value: T) {
  localStorage.setItem(`${MOCK_DATA_PREFIX}${key}`, JSON.stringify(value))
}

function compactQuery(params: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        (typeof value !== "string" || value.trim().length > 0)
    )
  )
}

function normalizeSearchValue(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLocaleLowerCase("vi-VN")
}

// Ánh xạ filter value → các từ khóa trong tên gói (vì backend trả về tên tiếng Việt)
const PLAN_ALIASES: Record<string, string[]> = {
  free: ["mien phi", "khoi dau", "free", "starter"],
  basic: ["co ban", "basic", "pho thong"],
  pro: ["chuyen nghiep", "pro", "nang cao", "professional"],
  enterprise: ["doanh nghiep", "enterprise", "cao cap"]
}

function planMatchesFilter(planName: string, filterValue: string): boolean {
  if (!filterValue) return true
  const normalizedPlan = normalizeSearchValue(planName)
  const normalizedFilter = normalizeSearchValue(filterValue)
  // Khớp trực tiếp
  if (normalizedPlan.includes(normalizedFilter)) return true
  // Khớp qua alias map
  const aliases = PLAN_ALIASES[normalizedFilter] ?? []
  return aliases.some((alias) => normalizedPlan.includes(alias))
}

const getMockBusinesses = (): AdminBusiness[] =>
  readMockData(
    "businesses",
    businesses.map(([name, owner, plan, status, subscriptionId, users]) => ({
      name,
      owner,
      plan,
      status,
      subscriptionId,
      users: Number(users),
      subdomain: normalizeSearchValue(name).replaceAll(" ", "-")
    }))
  )

const getMockUsers = (): AdminUser[] => {
  const users: AdminUser[] = userRows.map(
    ([name, organization, role, status, lastLogin]) => ({
      businessId: businesses.find(
        (business) => business[0] === organization
      )?.[4],
      name,
      organization,
      role,
      status,
      lastLogin
    })
  )

  for (const [businessName, , , , , userCount] of businesses) {
    const currentCount = users.filter(
      (user) => user.organization === businessName
    ).length
    for (let index = currentCount; index < Number(userCount); index += 1) {
      users.push({
        businessId: businesses.find(
          (business) => business[0] === businessName
        )?.[4],
        name: `${businessName} · Nhân viên ${String(index).padStart(2, "0")}`,
        organization: businessName,
        role: "Nhân viên",
        status: "Hoạt động",
        lastLogin: "—"
      })
    }
  }

  return users
}

const getMockPlans = (): AdminPlan[] =>
  readMockData(
    "plans",
    plans.map(([name, price, ...limits]) => ({ name, price, limits }))
  )

const getMockSubscriptions = (): AdminSubscription[] =>
  readMockData(
    "subscriptions",
    subscriptions.map(([id, business, plan, cycle, status]) => ({
      id,
      business,
      plan,
      cycle,
      status
    }))
  )

const getMockJobs = (): AdminJob[] => {
  const defaults = jobs.map(
    ([id, business, errorCode, attempts, createdAt, status]) => ({
      id,
      business,
      errorCode,
      attempts,
      createdAt,
      status
    })
  )
  const stored = readMockData("jobs", defaults)
  const storedById = new Map(stored.map((job) => [job.id, job]))
  return defaults
    .map((job) => ({
      ...job,
      ...storedById.get(job.id),
      status: storedById.get(job.id)?.status ?? job.status
    }))
    .map((job) => ({
      ...job,
      status:
        job.status ??
        (Number(job.attempts.split(" / ")[0] ?? 0) >= 3
          ? "pending"
          : "retrying")
    }))
}

const getMockDashboard = (): AdminDashboard => {
    const businesses = getMockBusinesses()
    const subscriptions = getMockSubscriptions()
    const jobs = getMockJobs()
    const activeBusinesses = businesses.filter((business) => business.status === "Hoạt động").length
    const expiringSubscriptions = subscriptions.filter((subscription) => subscription.status === "Sắp hết hạn").length
    const pendingJobs = jobs.filter((job) => job.status === "pending")
    const exhaustedJobs = pendingJobs.filter((job) => job.attempts.startsWith("3 /")).length

    return {
      ...dashboard,
      metrics: dashboard.metrics.map((metric) => {
        if (metric.label === "Doanh nghiệp hoạt động") {
          return { ...metric, value: `${activeBusinesses} / ${businesses.length}` }
        }
        if (metric.label === "Thuê bao sắp hết hạn") {
          return { ...metric, value: String(expiringSubscriptions) }
        }
        if (metric.label === "Job cần xử lý") {
          return { ...metric, value: String(pendingJobs.length), change: `${exhaustedJobs} job đã vượt số lần thử` }
        }
        return metric
      }),
      services: dashboard.services.map((service) =>
        service.name === "Hàng đợi"
          ? { ...service, detail: `${pendingJobs.length} job cần xử lý` }
          : service
      )
    }
}

const getMockLimits = (): AdminLimit[] => limits.map((item) => ({ ...item }))

const getMockServices = (): AdminService[] =>
  services.map(([name, status, load, updatedAt]) => ({
    name,
    status,
    load,
    updatedAt
  }))

const getMockAuditLogs = (): AdminAuditLog[] =>
  auditLogs.map(([id, time, actor, scope, action, target, result]) => ({
    id,
    time,
    actor,
    scope,
    action,
    target,
    result
  }))

const getMockIntegrations = (): AdminIntegration[] =>
  integrations.map(
    ([business, channel, environment, status, lastSync], index) => ({
      id: `INT-${String(index + 1).padStart(4, "0")}`,
      business,
      channel,
      environment,
      status,
      lastSync
    })
  )

const getMockNotifications = (): AdminNotification[] =>
  readMockData("notifications", [
    {
      id: "NTF-0001",
      title: "Bảo trì hệ thống định kỳ",
      audience: "Toàn bộ doanh nghiệp",
      type: "Bảo trì",
      status: "Đã gửi",
      sentAt: "25/10 · 09:00",
      content: "Hệ thống sẽ bảo trì từ 00:00 đến 02:00 ngày 29/10/2026."
    },
    {
      title: "Cập nhật tính năng kiểm kho",
      audience: "Doanh nghiệp gói Pro",
      type: "Cập nhật",
      status: "Đã gửi",
      sentAt: "23/10 · 15:30",
      id: "NTF-0002",
      content: "Tính năng kiểm kho đã được cập nhật."
    },
    {
      title: "Hướng dẫn kết nối Shopee",
      audience: "Nhóm Mộc Store",
      type: "Hướng dẫn",
      status: "Bản nháp",
      sentAt: "—",
      id: "NTF-0003",
      content: "Hướng dẫn kết nối Shopee."
    }
  ]).map((notification, index) => ({
    ...notification,
    id: notification.id ?? `NTF-${String(index + 1).padStart(4, "0")}`,
    content: notification.content ?? "Nội dung thông báo đang được cập nhật."
  }))

const getMockPlatformAdmins = (): PlatformAdmin[] =>
  readMockData("platform-admins", defaultPlatformAdmins)

type AdminTenantResponse = {
  id: string
  code?: string
  name: string
  subdomain: string
  phone?: string | null
  email?: string | null
  address?: string | null
  status: AdminTenantStatus
  suspendedReason?: string | null
  suspendedAt?: string | null
  createdAt: string
  owner?: {
    accountId?: string
    name?: string
    email?: string
    phoneMasked?: string
  }
  plan?: {
    code?: string
    name?: string
  }
  currentSubscription?: {
    id: string
    code?: string
    plan?: {
      code?: string
      name?: string
    }
    billingCycle?: string
    priceMonthly?: number
    startedAt?: string
    expiresAt?: string | null
    status?: string
    isExpiringSoon?: boolean
    daysLeft?: number
  } | null
  branches?: {
    used?: number
    limit?: number
  }
}

type AdminTenantsListResponse = {
  data: AdminTenantResponse[]
  pagination?: {
    currentPage: number
    totalPages?: number
    totalRecords: number
  }
}

type AdminAccountResponse = {
  phoneMasked?: string | null
  memberships: Array<{ tenantId: string; tenantName: string; role: string }>
  id: string
  email: string
  name: string
  phone?: string | null
  status: "active" | "pending_verification" | "disabled"
  role?: string | null
  roles?: string[] | null
  tenants?: Array<{ id: string; name: string; role?: string }> | null
  lastLoginAt?: string | null
  createdAt: string
}

type AdminSessionResponse = {
  id: string
  device?: string | null
  ip?: string | null
  lastUsedAt: string
  isCurrent: boolean
}

type AdminPlanResponse = {
  id: string
  description?: string | null
  code: string
  name: string
  priceMonthly: number
  status?: "active" | "hidden"
  quotas: {
    branches: number
    users: number
    products: number
    storageGb: number
  }
}

type AdminUsageResponse = {
  branches: { used: number; limit: number }
  users: { used: number; limit: number }
  products: { used: number; limit: number }
  storageGb: { used: number; limit: number }
  tenantId?: string
  tenant?: { id?: string; name?: string }
  plan?: { code?: string; name?: string }
  usage?: {
    branches?: number
    users?: number
    products?: number
    storageGb?: number
  }
  quotas?: {
    branches?: number
    users?: number
    products?: number
    storageGb?: number
  }
  warning?: "normal" | "near_limit" | "at_limit"
}

type AdminSettingsResponse = {
  general?: {
    platformName?: string
    supportEmail?: string
    timezone?: string
    dateFormat?: string
    currency?: string
    defaultLocale?: string
  }
  security?: {
    lockoutMaxAttempts?: number
    lockoutWindowMinutes?: number
    resetLinkTtlMinutes?: number
    resetLinkSingleUse?: boolean
    auditRetentionMonths?: number
  }
  email?: { senderName?: string; senderEmail?: string }
  billing?: { graceDays?: number }
}

const tenantStatusToLabel = (status: AdminTenantStatus | string) => {
  const s = (status || "").trim().toLowerCase()
  if (s === "active" || s === "hoạt động") return "Hoạt động"
  if (s === "trial" || s === "trialing" || s === "đang thử") return "Đang thử"
  if (
    s === "suspended" ||
    s === "inactive" ||
    s === "disabled" ||
    s === "đã khóa" ||
    s === "đang khóa"
  )
    return "Đã khóa"
  return status || "Đang cập nhật"
}

const tenantStatusFromLabel = (
  status?: string
): AdminTenantStatus | undefined => {
  if (!status) return undefined
  const s = status.trim().toLowerCase()
  if (s === "active" || s === "hoạt động") return "active"
  if (s === "trial" || s === "trialing" || s === "đang thử") return "trial"
  if (
    s === "suspended" ||
    s === "inactive" ||
    s === "disabled" ||
    s === "đã khóa" ||
    s === "đang khóa"
  )
    return "suspended"
  return undefined
}

const tenantToBusiness = (tenant: AdminTenantResponse): AdminBusiness => ({
  name: tenant.name,
  owner: tenant.owner?.name ?? tenant.owner?.email ?? tenant.email ?? "Đang cập nhật",
  plan: tenant.plan?.name ?? tenant.plan?.code ?? "Đang cập nhật",
  status: tenantStatusToLabel(tenant.status),
  subscriptionId: tenant.id ?? tenant.code ?? tenant.subdomain,
  code: tenant.code,
  users: undefined,
  subdomain: tenant.subdomain,
  branches: tenant.branches ? { used: tenant.branches.used ?? 0, limit: tenant.branches.limit ?? 0 } : undefined
})

const accountStatusToLabel = (status: AdminAccountResponse["status"]) =>
  status === "active"
    ? "Hoạt động"
    : status === "disabled"
      ? "Đã khóa"
      : "Chờ xác minh"

const accountStatusFromLabel = (status?: string) =>
  status === "Hoạt động" || status === "active"
    ? "active"
    : (status === "Đã khóa" || status === "Đang khóa" || status === "disabled")
      ? "disabled"
      : (status === "Chờ xác minh" || status === "Chưa xác thực" || status === "pending_verification")
        ? "pending_verification"
        : undefined

const accountRoleFromLabel = (role?: string) =>
  role === "Chủ cửa hàng"
    ? "owner"
    : role === "Quản lý chi nhánh"
      ? "branch_manager"
      : (role === "Nhân viên bán hàng" || role === "Nhân viên")
        ? "sales_staff"
        : role === "Nhân viên kho"
          ? "warehouse_staff"
          : role === "Kế toán"
            ? "accountant"
            : role

const accountRoleToLabel = (role?: string) => {
  switch (role) {
    case "owner":
      return "Chủ cửa hàng"
    case "branch_manager":
      return "Quản lý chi nhánh"
    case "sales_staff":
      return "Nhân viên bán hàng"
    case "warehouse_staff":
      return "Nhân viên kho"
    case "accountant":
      return "Kế toán"
    case "admin":
      return "Quản trị viên"
    case "custom":
      return "Tùy chỉnh"
    default:
      return role || "Nhân viên"
  }
}

const accountToUser = (account: AdminAccountResponse): AdminUser => {
  const roleName = account.memberships?.[0]?.role ?? account.role ?? account.roles?.[0]
  const formatLastLogin = (iso?: string | null) => {
    if (!iso) return "—"
    try {
      const d = new Date(iso)
      if (isNaN(d.getTime())) return iso
      return d.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      })
    } catch {
      return iso
    }
  }

  return {
    id: account.id,
    email: account.email,
    businessId: account.memberships?.[0]?.tenantId,
    name: account.name,
    organization: account.memberships?.map((membership) => membership.tenantName).join(", ") || "Chưa có doanh nghiệp",
    role: accountRoleToLabel(roleName),
    status: accountStatusToLabel(account.status),
    lastLogin: formatLastLogin(account.lastLoginAt)
  }
}

const planToAdminPlan = (plan: AdminPlanResponse): AdminPlan => ({
  id: plan.id,
  description: plan.description,
  status: plan.status,
  priceMonthly: plan.priceMonthly,
  code: plan.code,
  name: plan.name,
  price: `${plan.priceMonthly.toLocaleString("vi-VN")}đ`,
  limits: [
    `${plan.quotas.branches} chi nhánh`,
    `${plan.quotas.users} người dùng`,
    `${plan.quotas.products} sản phẩm`,
    `${plan.quotas.storageGb} GB lưu trữ`
  ]
})

const usageToAdminLimit = (usage: AdminUsageResponse): AdminLimit => {
  const current = { branches: usage.branches.used, users: usage.users.used, products: usage.products.used, storageGb: usage.storageGb.used }
  const quota = { branches: usage.branches.limit, users: usage.users.limit, products: usage.products.limit, storageGb: usage.storageGb.limit }
  const percentage = (value: number | undefined, limit: number | undefined) =>
    limit && value !== undefined ? Math.min(100, Math.round((value / limit) * 100)) : value ? 100 : 0
  const detail = [
    { resource: "Chi nhánh", percent: percentage(current.branches, quota.branches), value: `${current.branches ?? 0}/${quota.branches ?? 0}` },
    { resource: "Người dùng", percent: percentage(current.users, quota.users), value: `${current.users ?? 0}/${quota.users ?? 0}` },
    { resource: "Sản phẩm", percent: percentage(current.products, quota.products), value: `${current.products ?? 0}/${quota.products ?? 0}` },
    { resource: "Dung lượng", percent: percentage(current.storageGb, quota.storageGb), value: `${current.storageGb ?? 0}/${quota.storageGb ?? 0} GB` }
  ] as const
  const label = usage.warning === "at_limit" ? "Vượt hạn mức" : usage.warning === "near_limit" ? "Gần hạn mức" : "Bình thường"
  return {
    business: usage.tenant?.name ?? usage.tenantId ?? "Đang cập nhật",
    plan: usage.plan?.name ?? usage.plan?.code ?? "Đang cập nhật",
    branches: detail[0].value,
    users: detail[1].value,
    products: detail[2].value,
    storage: detail[3].value,
    alert: label,
    detail
  }
}

export const adminApi = {
  async saveNotificationDraft(input: CreateNotificationInput, id?: string): Promise<AdminNotification> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.saveNotification(input, id)
    const notification: AdminNotification = {
      id: id ?? `NTF-${crypto.randomUUID()}`, title: input.title, content: input.content,
      type: input.type, audience: input.plan ? `Theo gói · ${input.plan}` : "Toàn bộ doanh nghiệp",
      audienceConfig: input.audienceConfig, status: "Bản nháp", sentAt: "Vừa lưu", scheduledAt: input.scheduledAt ?? null
    }
    writeMockData("notifications", [...getMockNotifications().filter((item) => item.id !== notification.id), notification])
    return notification
  },
  async sendNotification(id: string, scheduledAt?: string): Promise<void> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.sendNotification(id, scheduledAt)
    writeMockData("notifications", getMockNotifications().map((item) => item.id === id ? {
      ...item, status: scheduledAt ? "Đã lên lịch" : "Đã gửi", scheduledAt: scheduledAt ?? null, sentAt: scheduledAt ?? "Vừa gửi"
    } : item))
  },
  async cancelNotification(id: string): Promise<void> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.cancelNotification(id)
    writeMockData("notifications", getMockNotifications().map((item) => item.id === id ? { ...item, status: "Bản nháp", scheduledAt: null } : item))
  },
  async deleteNotification(id: string): Promise<void> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.deleteNotification(id)
    writeMockData("notifications", getMockNotifications().filter((item) => item.id !== id))
  },
  async getMe(): Promise<{ id: string; name: string; email: string; role: string; environment: string }> {
    const { data } = await axiosClient.get<{ id: string; name: string; email: string; role: string; environment: string }>("/admin/me")
    return data
  },

  async logout(): Promise<void> {
    if (!USE_MOCK_ADMIN) await axiosClient.post("/admin/auth/logout")
  },

  async getPlatformAdmins(
    params: AdminsQuery = {}
  ): Promise<AdminPaginatedResponse<PlatformAdmin>> {
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 20)
    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      const items = getMockPlatformAdmins().filter(
        (admin) =>
          (!search ||
            normalizeSearchValue(`${admin.name} ${admin.email}`).includes(search)) &&
          (!params.role || admin.role === params.role) &&
          (!params.status || admin.status === params.status)
      )
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize
      }
    }

    const { data } = await axiosClient.get<{
      data: PlatformAdmin[]
      pagination?: { currentPage: number; totalRecords: number }
    }>("/admin/admins", {
      params: compactQuery({
        q: params.search,
        role: accountRoleFromLabel(params.role),
        status: accountStatusFromLabel(params.status),
        page,
        limit: pageSize
      })
    })
    return {
      items: data.data,
      total: data.pagination?.totalRecords ?? data.data.length,
      page: data.pagination?.currentPage ?? page,
      pageSize
    }
  },

  async createPlatformAdmin(
    input: CreatePlatformAdminInput
  ): Promise<PlatformAdmin> {
    if (USE_MOCK_ADMIN) {
      const admins = getMockPlatformAdmins()
      const admin: PlatformAdmin = {
        id: `ADM-${String(admins.length + 1).padStart(4, "0")}`,
        name: input.name,
        email: input.email.trim().toLowerCase(),
        role: input.role,
        status: "active",
        createdAt: new Date().toISOString()
      }
      writeMockData("platform-admins", [...admins, admin])
      return admin
    }
    const { data } = await axiosClient.post<PlatformAdmin>("/admin/admins", {
      name: input.name,
      email: input.email.trim().toLowerCase(),
      role: input.role,
      ...(input.password ? { password: input.password } : {})
    })
    return data
  },

  async updatePlatformAdmin(
    adminId: string,
    input: UpdatePlatformAdminInput
  ): Promise<PlatformAdmin> {
    if (USE_MOCK_ADMIN) {
      const admins = getMockPlatformAdmins()
      const index = admins.findIndex((admin) => admin.id === adminId)
      if (index < 0) throw new Error(`Platform admin ${adminId} was not found`)
      const updated = { ...admins[index], ...input }
      admins[index] = updated
      writeMockData("platform-admins", admins)
      return updated
    }
    const { data } = await axiosClient.patch<PlatformAdmin>(
      `/admin/admins/${adminId}`,
      input
    )
    return data
  },

  async getDashboard(params: { from?: string; to?: string } = {}): Promise<AdminDashboard> {
    if (USE_MOCK_ADMIN) return getMockDashboard()
    return adminLiveApi.dashboard(params)
  },

  async getBusinesses(
    params: AdminBusinessQuery = {}
  ): Promise<AdminBusiness[]> {
    const normalizedFilterStatus = tenantStatusFromLabel(params.status)

    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      return getMockBusinesses().filter((business) => {
        const matchesSearch =
          !search ||
          [business.name, business.owner, business.subscriptionId].some(
            (value) => normalizeSearchValue(value).includes(search)
          )
        const businessNormalizedStatus = tenantStatusFromLabel(business.status)
        const matchesStatus =
          !normalizedFilterStatus ||
          businessNormalizedStatus === normalizedFilterStatus ||
          business.status === params.status

        const matchesPlan = planMatchesFilter(business.plan, params.plan ?? "")

        return matchesSearch && matchesStatus && matchesPlan
      })
    }
    // Lọc plan ở client-side vì backend có thể dùng plan code khác tên hiển thị
    const tenants = await allAdminPages<AdminTenantResponse>(async (page) => (await axiosClient.get<AdminTenantsListResponse>(
      "/admin/tenants",
      {
        params: compactQuery({
          q: params.search,
          status: normalizedFilterStatus,
          page,
          limit: 100
        })
      }
    )).data)
    const list = tenants.map(tenantToBusiness)

    return list.filter((business) => {
      const businessNormalizedStatus = tenantStatusFromLabel(business.status)
      const matchesStatus =
        !normalizedFilterStatus ||
        businessNormalizedStatus === normalizedFilterStatus ||
        business.status === params.status

      // So sánh không phân biệt hoa thường, hỗ trợ cả tên tiếng Anh và tiếng Việt
      const matchesPlan = planMatchesFilter(business.plan, params.plan ?? "")

      return matchesStatus && matchesPlan
    })
  },

  async getBusinessDetail(businessId: string): Promise<AdminBusinessDetail> {
    if (USE_MOCK_ADMIN) {
      const detail = businessDetails[businessId as keyof typeof businessDetails]
      if (detail) return detail
      const business = getMockBusinesses().find(
        (item) => item.subscriptionId === businessId
      )
      if (!business) throw new Error(`Business ${businessId} was not found`)
      return {
        id: business.subscriptionId,
        code: business.code,
        name: business.name,
        subdomain: business.subdomain,
        ownerName: business.owner,
        ownerEmail: `${normalizeSearchValue(business.owner).replaceAll(
          " ",
          "."
        )}@omniretail.vn`,
        taxCode: "Đang cập nhật",
        createdAt: "Đang cập nhật",
        plan: business.plan,
        billingCycle: "Chu kỳ tháng",
        price: "Theo gói hiện tại",
        subscriptionStatus: business.status,
        subscriptionNotice: `${business.name} · ${business.subscriptionId}`
      }
    }
    const { data } = await axiosClient.get<AdminTenantResponse>(
      `/admin/tenants/${businessId}`
    )
    const sub = data.currentSubscription
    const planName =
      sub?.plan?.name ??
      data.plan?.name ??
      sub?.plan?.code ??
      data.plan?.code ??
      "Chưa kích hoạt gói"
    const cycleLabel =
      sub?.billingCycle === "monthly"
        ? "Chu kỳ tháng"
        : sub?.billingCycle === "yearly"
          ? "Chu kỳ năm"
          : sub?.billingCycle ?? "Chu kỳ tháng"
    const formattedPrice =
      typeof sub?.priceMonthly === "number"
        ? sub.priceMonthly === 0
          ? "Miễn phí"
          : `${sub.priceMonthly.toLocaleString("vi-VN")} đ/tháng`
        : "Theo gói hiện tại"
    const subStatus = sub?.status
      ? tenantStatusToLabel(sub.status)
      : tenantStatusToLabel(data.status)
    const subscriptionNotice = sub?.code
      ? `Mã thuê bao: ${sub.code}${
          sub.daysLeft !== undefined ? ` · Còn ${sub.daysLeft} ngày` : ""
        }`
      : `${data.name} · ${data.code ?? data.id}`

    const formatDate = (isoString?: string | null) => {
      if (!isoString) return undefined
      try {
        const d = new Date(isoString)
        if (isNaN(d.getTime())) return isoString
        return d.toLocaleDateString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric"
        })
      } catch {
        return isoString
      }
    }

    return {
      id: data.id,
      ownerAccountId: data.owner?.accountId,
      code: data.code,
      name: data.name,
      subdomain: data.subdomain,
      address: data.address ?? undefined,
      phone: data.phone ?? undefined,
      email: data.email ?? undefined,
      ownerName: data.owner?.name ?? "Đang cập nhật",
      ownerEmail: data.owner?.email ?? data.email ?? "Đang cập nhật",
      taxCode: "Đang cập nhật",
      createdAt: formatDate(data.createdAt) ?? data.createdAt,
      plan: planName,
      billingCycle: cycleLabel,
      price: formattedPrice,
      subscriptionStatus: subStatus,
      subscriptionNotice,
      subscriptionId: sub?.id,
      subscriptionCode: sub?.code,
      subscriptionStartedAt: formatDate(sub?.startedAt),
      subscriptionExpiresAt: formatDate(sub?.expiresAt),
      subscriptionDaysLeft: sub?.daysLeft
    }
  },

  async getUsers(
    params: AdminUserQuery = {}
  ): Promise<AdminPaginatedResponse<AdminUser>> {
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 7)
    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      const items = getMockUsers().filter(
        (user) =>
          (!search ||
            normalizeSearchValue(
              `${user.name} ${user.organization} ${user.role} ${user.status}`
            ).includes(search)) &&
          (!params.role || user.role === params.role) &&
          (!params.status || user.status === params.status)
      )
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize
      }
    }
    const { data } = await axiosClient.get<{
      data: AdminAccountResponse[]
      pagination?: { currentPage: number; totalRecords: number }
    }>("/admin/accounts", {
      params: compactQuery({
        q: params.search,
        role: accountRoleFromLabel(params.role),
        status: accountStatusFromLabel(params.status),
        page,
        limit: pageSize
      })
    })
    return {
      items: data.data.map(accountToUser),
      total: data.pagination?.totalRecords ?? data.data.length,
      page: data.pagination?.currentPage ?? page,
      pageSize
    }
  },

  async getUserDetail(businessId: string): Promise<AdminUserDetail> {
    if (USE_MOCK_ADMIN) {
      const business = getMockBusinesses().find(
        (item) => item.subscriptionId === businessId
      )
      const user = business
        ? getMockUsers().find(
            (item) =>
              item.organization === business.name &&
              item.role === "Chủ cửa hàng"
          ) ?? {
            name: business.owner,
            organization: business.name,
            role: "Chủ cửa hàng",
            status: business.status,
            lastLogin: "—"
          }
        : getMockUsers().find((item) => item.organization === "Nền tảng")
      if (!user) throw new Error(`User ${businessId} was not found`)
      const sessions: AdminUserSession[] = [
        {
          device: "Chrome trên Windows",
          location: "Việt Nam",
          lastActive: user.lastLogin,
          status: "Đang hoạt động"
        },
        {
          device: "Safari trên iPhone",
          location: "Việt Nam",
          lastActive: "25/10/2026 · 20:10",
          status: "Đã đăng xuất"
        }
      ]
      const activities: AdminUserActivity[] = [
        {
          action: "Đăng nhập hệ thống",
          time: user.lastLogin,
          source: "Web Admin"
        },
        {
          action: "Cập nhật thông tin tài khoản",
          time: "23/10/2026 · 08:32",
          source: "Web Admin"
        },
        {
          action: "Đổi mật khẩu",
          time: "20/10/2026 · 14:05",
          source: "Web Admin"
        }
      ]
      return {
        user,
        email: `${normalizeSearchValue(user.name).replaceAll(
          " ",
          "."
        )}@omniretail.vn`,
        phone: "Đang cập nhật",
        sessions,
        activities
      }
    }
    const { data } = await axiosClient.get<AdminAccountResponse>(
      `/admin/accounts/${businessId}`
    )
    const sessions = await allAdminPages<AdminSessionResponse>(async (page) =>
      (await axiosClient.get<AdminList<AdminSessionResponse>>(`/admin/accounts/${businessId}/sessions`, {
        params: { page, limit: 100 }
      })).data)
    return {
      user: accountToUser(data),
      email: data.email,
      phone: data.phoneMasked ?? "Đang cập nhật",
      sessions: sessions.map((session) => ({
        device: session.device ?? "Đang cập nhật",
        location: session.ip ?? "Đang cập nhật",
        lastActive: session.lastUsedAt,
        status: "Đang hoạt động"
      })),
      activities: []
    }
  },

  async revokeUserSessions(accountId: string): Promise<void> {
    if (USE_MOCK_ADMIN) return
    await axiosClient.post(`/admin/accounts/${accountId}/revoke-sessions`)
  },

  async getBusinessUsers(
    businessId: string,
    params: AdminBusinessUsersQuery = {}
  ): Promise<AdminPaginatedResponse<AdminUser>> {
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 7)
    if (USE_MOCK_ADMIN) {
      const business = getMockBusinesses().find(
        (item) => item.subscriptionId === businessId
      )
      if (!business) throw new Error(`Business ${businessId} was not found`)
      const search = normalizeSearchValue(params.search ?? "")
      const items = getMockUsers()
        .filter((user) => user.organization === business.name)
        .filter(
          (user) =>
            (!search ||
              normalizeSearchValue(
                `${user.name} ${user.role} ${user.status}`
              ).includes(search)) &&
            (!params.role || user.role === params.role) &&
            (!params.status || user.status === params.status)
        )
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize
      }
    }
    const { data } = await axiosClient.get<AdminList<AdminAccountResponse>>("/admin/accounts", {
      params: compactQuery({ tenantId: businessId, q: params.search,
        role: accountRoleFromLabel(params.role), status: accountStatusFromLabel(params.status), page, limit: pageSize })
    })
    return {
      items: data.data.map((account) => {
        const membership = account.memberships?.find((item) => item.tenantId === businessId)
        return { ...accountToUser(account), businessId, organization: membership?.tenantName ?? "—", role: accountRoleToLabel(membership?.role) }
      }),
      total: data.pagination?.totalRecords ?? data.data.length,
      page: data.pagination?.currentPage ?? page, pageSize
    }
  },

  async getPlans(): Promise<AdminPlan[]> {
    if (USE_MOCK_ADMIN) return getMockPlans()
    const { data } = await axiosClient.get<{ data: AdminPlanResponse[] }>("/admin/plans")
    return data.data.map(planToAdminPlan)
  },

  async getSubscriptions(): Promise<AdminSubscription[]> {
    if (USE_MOCK_ADMIN) return getMockSubscriptions()
    return allAdminPages(async (page) => {
      const result = await adminApi.getSubscriptionsPage({ page, pageSize: 100 })
      return { data: result.items, pagination: { currentPage: result.page, totalRecords: result.total } }
    })
  },

  async getBusinessSubscriptions(businessId: string): Promise<AdminSubscription[]> {
    if (USE_MOCK_ADMIN) {
      const business = await adminApi.getBusinessDetail(businessId)
      return getMockSubscriptions().filter((item) => item.business === business.name)
    }
    const rows = await allAdminPages<SubscriptionResponse>(async (page) =>
      (await axiosClient.get<AdminList<SubscriptionResponse>>("/admin/subscriptions", {
        params: { tenantId: businessId, page, limit: 100 }
      })).data)
    return rows.map(subscriptionToRow)
  },

  async getSubscriptionsPage(
    params: AdminSubscriptionQuery = {}
  ): Promise<AdminPaginatedResponse<AdminSubscription>> {
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 7)
    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      const items = getMockSubscriptions().filter(
        (subscription) =>
          (!search ||
            normalizeSearchValue(
              `${subscription.id} ${subscription.business} ${subscription.plan}`
            ).includes(search)) &&
          (!params.plan || subscription.plan === params.plan) &&
          (!params.status || subscription.status === params.status) &&
          (!params.cycle ||
            subscription.cycle
              .toLocaleLowerCase("vi-VN")
              .includes(params.cycle.toLocaleLowerCase("vi-VN")))
      )
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize
      }
    }
    const { data } = await axiosClient.get<{
      data: SubscriptionResponse[]
      pagination?: { currentPage: number; totalRecords: number }
    }>("/admin/subscriptions", {
      params: compactQuery({
        q: params.search,
        planCode: params.plan?.toLowerCase(),
        status: ({ "Hoạt động": "active", "Đang hoạt động": "active", "Đã hết hạn": "expired", "Quá hạn thanh toán": "past_due" } as Record<string, string>)[params.status ?? ""] ?? (params.status === "Sắp hết hạn" ? undefined : params.status),
        isExpiringSoon: params.status === "Sắp hết hạn" ? true : undefined,
        page,
        limit: pageSize
      })
    })
    return {
      items: data.data.map(subscriptionToRow),
      total: data.pagination?.totalRecords ?? data.data.length,
      page: data.pagination?.currentPage ?? page,
      pageSize
    }
  },

  async getSubscriptionDetail(
    subscriptionId: string
  ): Promise<AdminSubscriptionDetail> {
    if (USE_MOCK_ADMIN) {
      const subscription = getMockSubscriptions().find(
        (item) => item.id === subscriptionId
      )
      if (!subscription)
        throw new Error(`Subscription ${subscriptionId} was not found`)
      const business = getMockBusinesses().find(
        (item) => item.name === subscription.business
      )
      const price =
        subscription.plan === "Pro"
          ? "599.000đ / tháng"
          : subscription.plan === "Basic"
            ? "299.000đ / tháng"
            : "0đ / tháng"
      return {
        ...subscription,
        businessId: business?.subscriptionId ?? "",
        price,
        startsAt: subscription.cycle.split(" – ")[0] ?? "Đang cập nhật",
        endsAt: subscription.cycle.split(" – ")[1] ?? "Đang cập nhật",
        nextPayment: subscription.cycle.split(" – ")[1] ?? "Đang cập nhật",
        history: [
          {
            time: "23/09/2026 · 09:12",
            event: "Gia hạn thuê bao",
            plan: subscription.plan,
            effectiveAt: subscription.cycle.split(" – ")[0] ?? "Đang cập nhật",
            actor: business?.owner ?? "Hệ thống"
          },
          {
            time: "01/08/2026 · 14:33",
            event: "Cập nhật gói dịch vụ",
            plan: subscription.plan,
            effectiveAt: subscription.cycle.split(" – ")[0] ?? "Đang cập nhật",
            actor: "Quản trị viên"
          }
        ]
      }
    }
    const { data } = await axiosClient.get<SubscriptionResponse>(
      `/admin/subscriptions/${subscriptionId}`
    )
    return { ...subscriptionToRow(data), businessId: data.tenant.id,
      expiresOn: data.expiresAt ? new Date(data.expiresAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }) : "",
      price: `${(data.plan.priceMonthly ?? 0).toLocaleString("vi-VN")}đ / tháng`,
      startsAt: adminDate(data.startedAt), endsAt: adminDate(data.expiresAt), nextPayment: adminDate(data.expiresAt),
      history: (data.history ?? []).map(subscriptionEventToRow) }
  },

  async getSubscriptionEvents(
    subscriptionId: string,
    params: { page?: number; pageSize?: number } = {}
  ): Promise<AdminPaginatedResponse<AdminSubscriptionHistory>> {
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 20)
    if (USE_MOCK_ADMIN) {
      const detail = await adminApi.getSubscriptionDetail(subscriptionId)
      return {
        items: detail.history,
        total: detail.history.length,
        page,
        pageSize
      }
    }
    const { data } = await axiosClient.get<{
      data: SubscriptionEventResponse[]
      pagination?: { currentPage: number; totalRecords: number }
    }>(`/admin/subscriptions/${subscriptionId}/events`, {
      params: { page, limit: pageSize }
    })
    return {
      items: data.data.map(subscriptionEventToRow),
      total: data.pagination?.totalRecords ?? data.data.length,
      page: data.pagination?.currentPage ?? page,
      pageSize
    }
  },

  async recordSubscriptionPayment(
    subscriptionId: string,
    input: RecordSubscriptionPaymentInput
  ): Promise<void> {
    if (USE_MOCK_ADMIN) return
    await axiosClient.post(`/admin/subscriptions/${subscriptionId}/payments`, input)
  },

  async getJobs(): Promise<AdminJob[]> {
    if (!USE_MOCK_ADMIN) throw new Error("Chức năng này chưa có API quản trị trong Swagger.")
    if (USE_MOCK_ADMIN) return getMockJobs()
    const { data } = await axiosClient.get<AdminJob[]>("/admin/jobs")
    return data
  },

  async getJobsPage(
    params: AdminJobQuery = {}
  ): Promise<AdminPaginatedResponse<AdminJob>> {
    if (!USE_MOCK_ADMIN) throw new Error("Chức năng này chưa có API quản trị trong Swagger.")
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 7)
    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      const items = getMockJobs().filter((job) => {
        return (
          (!search ||
            normalizeSearchValue(
              `${job.id} ${job.business} ${job.errorCode}`
            ).includes(search)) &&
          (!params.status || job.status === params.status)
        )
      })
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize
      }
    }
    const { data } = await axiosClient.get<AdminPaginatedResponse<AdminJob>>(
      "/admin/jobs",
      { params: { ...params, page, pageSize } }
    )
    return data
  },

  async getJobDetail(jobId: string): Promise<AdminJobDetail> {
    if (!USE_MOCK_ADMIN) throw new Error("Chức năng này chưa có API quản trị trong Swagger.")
    if (USE_MOCK_ADMIN) {
      const job = getMockJobs().find((item) => item.id === jobId)
      if (!job) throw new Error(`Job ${jobId} was not found`)
      const business = getMockBusinesses().find(
        (item) => item.name === job.business
      )
      return {
        ...job,
        businessId: business?.subscriptionId ?? "",
        platform: "Shopee",
        task: "Đồng bộ tồn kho",
        reference: `STK-${job.id.replace("JOB-", "")}-${
          business?.subscriptionId ?? "UNKNOWN"
        }`,
        errorMessage:
          "Nền tảng đối tác từ chối yêu cầu do vượt giới hạn gọi API. Hãy thử lại sau thời gian chờ.",
        attemptsHistory: [
          {
            attempt: "Lần 1",
            time: "22:01:02",
            result: job.errorCode,
            duration: "420 ms"
          },
          {
            attempt: "Lần 2",
            time: "22:03:02",
            result: job.errorCode,
            duration: "438 ms"
          },
          {
            attempt: "Lần 3",
            time: "22:07:02",
            result: job.errorCode,
            duration: "404 ms"
          }
        ]
      }
    }
    const { data } = await axiosClient.get<AdminJobDetail>(
      `/admin/jobs/${jobId}`
    )
    return data
  },

  async getLimits(): Promise<AdminLimit[]> {
    if (USE_MOCK_ADMIN) return getMockLimits()
    const data = await allAdminPages<AdminUsageResponse>(async (page) =>
      (await axiosClient.get<AdminList<AdminUsageResponse>>("/admin/usage", { params: { page, limit: 100 } })).data)
    return data.map(usageToAdminLimit)
  },

  async getLimitsPage(
    params: AdminLimitQuery = {}
  ): Promise<AdminPaginatedResponse<AdminLimit>> {
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 7)
    if (USE_MOCK_ADMIN) {
      const base = getMockLimits()
      const items = getMockBusinesses()
        .map(
          (business, index) =>
            base[index % base.length] && {
              ...base[index % base.length],
              business: business.name,
              plan: business.plan
            }
        )
        .filter((item): item is AdminLimit => Boolean(item))
        .filter(
          (item) =>
            (!params.search ||
              normalizeSearchValue(`${item.business} ${item.plan}`).includes(
                normalizeSearchValue(params.search)
              )) &&
            (!params.plan || item.plan === params.plan) &&
            (!params.alert || item.alert === params.alert)
        )
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize
      }
    }
    const { data } = await axiosClient.get<{
      data: AdminUsageResponse[]
      pagination?: { currentPage: number; totalRecords: number }
    }>("/admin/usage", {
      params: compactQuery({
        q: params.search,
        planCode: params.plan?.toLowerCase(),
        warning:
          params.alert === "Vượt hạn mức"
            ? "at_limit"
            : params.alert === "Gần hạn mức"
              ? "near_limit"
              : params.alert === "Bình thường"
                ? "normal"
                : undefined,
        page,
        limit: pageSize
      })
    })
    return {
      items: data.data.map(usageToAdminLimit),
      total: data.pagination?.totalRecords ?? data.data.length,
      page: data.pagination?.currentPage ?? page,
      pageSize
    }
  },

  async getLimitDetail(tenantId: string): Promise<AdminLimit> {
    if (USE_MOCK_ADMIN) {
      const item = getMockLimits()[0]
      if (!item) throw new Error(`Usage for tenant ${tenantId} was not found`)
      return item
    }
    const { data } = await axiosClient.get<AdminUsageResponse>(
      `/admin/usage/${tenantId}`
    )
    return usageToAdminLimit(data)
  },

  async getServices(): Promise<AdminService[]> {
    if (!USE_MOCK_ADMIN) throw new Error("Chức năng này chưa có API quản trị trong Swagger.")
    if (USE_MOCK_ADMIN) return getMockServices()
    const { data } = await axiosClient.get<AdminService[]>("/admin/monitoring")
    return data
  },

  async getIntegrations(): Promise<AdminIntegration[]> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.allIntegrations()
    if (USE_MOCK_ADMIN) return getMockIntegrations()
    const { data } = await axiosClient.get<AdminIntegration[]>(
      "/admin/integrations"
    )
    return data
  },

  async getAuditLogsPage(params: AdminAuditQuery = {}): Promise<AdminPaginatedResponse<AdminAuditLog>> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.audit(params)
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 7)
    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      const items = getMockAuditLogs().filter((log) =>
        (!search || normalizeSearchValue(`${log.actor} ${log.scope} ${log.action} ${log.target}`).includes(search)) &&
        (!params.scope || log.scope === params.scope) &&
        (!params.result || log.result === params.result)
      )
      return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize }
    }
    const { data } = await axiosClient.get<AdminPaginatedResponse<AdminAuditLog>>(
      "/admin/audit-logs",
      { params: { ...params, page, pageSize } }
    )
    return data
  },

  async getIntegrationsPage(
    params: AdminIntegrationQuery = {}
  ): Promise<AdminPaginatedResponse<AdminIntegration>> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.integrations(params)
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 4)
    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      const items = getMockIntegrations().filter(
        (item) =>
          (!search ||
            normalizeSearchValue(
              `${item.business} ${item.channel} ${item.environment} ${item.status}`
            ).includes(search)) &&
          (!params.channel || item.channel === params.channel) &&
          (!params.status || item.status === params.status)
      )
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize
      }
    }
    const { data } = await axiosClient.get<
      AdminPaginatedResponse<AdminIntegration>
    >("/admin/integrations", { params: { ...params, page, pageSize } })
    return data
  },

  async getIntegrationDetail(
    integrationId: string
  ): Promise<AdminIntegrationDetail> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.integrationDetail(integrationId)
    if (USE_MOCK_ADMIN) {
      const integration = getMockIntegrations().find(
        (item) => item.id === integrationId
      )
      if (!integration)
        throw new Error(`Integration ${integrationId} was not found`)
      return {
        ...integration,
        endpoint: `https://api.omniretail.vn/webhooks/${integration.id.toLowerCase()}`,
        shopName:
          integration.business === "Mộc Store"
            ? "Mộc Store Official"
            : `${integration.business} Official`,
        shopId: `SHOP-${String(integration.id).replace("INT-", "")}`,
        internalBranch:
          integration.business === "Mộc Store"
            ? "Chi nhánh 1 - Quận 1"
            : "Chi nhánh chính",
        tokenStatus:
          integration.status === "Xác thực lại" ? "Đã hết hạn" : "Còn hạn",
        tokenExpiresAt:
          integration.status === "Xác thực lại"
            ? "Hết hạn vào 15:30 - 28/10/2026"
            : "Hết hạn vào 15:30 - 28/11/2026",
        scopes: [
          "orders.read",
          "orders.write",
          "inventory.update",
          "products.read"
        ],
        inventorySync: "Một chiều: Kho nội bộ → Sàn",
        priceSync: "Tự động cập nhật giá lên sàn",
        orderPolling:
          integration.status === "Chưa đồng bộ"
            ? "Polling mỗi 5 phút"
            : "Webhook tự động",
        connectedAt: "26/10/2026 · 09:30",
        syncLogs: [
          {
            id: `${integration.id}-SYNC-01`,
            type: "Đồng bộ đơn hàng",
            result: "Thành công (200)",
            createdAt: "02/11/2026 · 09:45"
          },
          {
            id: `${integration.id}-SYNC-02`,
            type: "Cập nhật tồn kho SKU-102",
            result:
              integration.status === "Xác thực lại"
                ? "Thất bại (401)"
                : "Thành công (200)",
            errorMessage:
              integration.status === "Xác thực lại"
                ? "Shopee API Error: Access token expired"
                : undefined,
            createdAt: "01/11/2026 · 18:20"
          },
          {
            id: `${integration.id}-SYNC-03`,
            type: "Kéo danh mục sản phẩm",
            result: "Thành công (200)",
            createdAt: "01/11/2026 · 12:05"
          },
          {
            id: `${integration.id}-SYNC-04`,
            type: "Đồng bộ đơn hàng",
            result: "Thành công (200)",
            createdAt: "31/10/2026 · 16:40"
          },
          {
            id: `${integration.id}-SYNC-05`,
            type: "Cập nhật tồn kho SKU-087",
            result: "Thất bại (500)",
            errorMessage: "Sàn phản hồi lỗi tạm thời, hệ thống sẽ thử lại.",
            createdAt: "30/10/2026 · 10:12"
          }
        ],
        webhooks: [
          {
            id: `${integration.id}-WH-01`,
            event: "order.created",
            status: "Đã nhận",
            receivedAt: "02/11/2026 · 09:42"
          },
          {
            id: `${integration.id}-WH-02`,
            event: "product.updated",
            status: "Đã xử lý",
            receivedAt: "02/11/2026 · 09:38"
          }
        ]
      }
    }
    const { data } = await axiosClient.get<AdminIntegrationDetail>(
      `/admin/integrations/${integrationId}`
    )
    return data
  },

  async getNotifications(): Promise<AdminNotification[]> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.allNotifications()
    if (USE_MOCK_ADMIN) return getMockNotifications()
    const { data } = await axiosClient.get<AdminNotification[]>(
      "/admin/notifications"
    )
    return data
  },

  async getSettings(): Promise<AdminSettings> {
    if (USE_MOCK_ADMIN) return readMockData("settings", { ...settings })
    const { data } = await axiosClient.get<AdminSettingsResponse>("/admin/settings")
    return {
      platformName: data.general?.platformName ?? "",
      supportEmail: data.general?.supportEmail ?? "",
      timezone: data.general?.timezone ?? "Asia/Ho_Chi_Minh",
      dateFormat: data.general?.dateFormat ?? "dd/mm/yyyy",
      currency: data.general?.currency ?? "VND",
      language: data.general?.defaultLocale ?? "vi",
      loginLockPolicy: data.security
        ? `${data.security.lockoutMaxAttempts ?? 5} lần / ${data.security.lockoutWindowMinutes ?? 15} phút`
        : "",
      resetLinkPolicy: data.security
        ? `${data.security.resetLinkTtlMinutes ?? 30} phút${data.security.resetLinkSingleUse === false ? "" : " · dùng một lần"}`
        : "",
      auditRetention: data.security?.auditRetentionMonths
        ? `${data.security.auditRetentionMonths} tháng`
        : "",
      emailSender: data.email?.senderName ?? "",
      emailReplyTo: data.email?.senderEmail ?? "",
      emailFooter: ""
    }
  },

  async updateSettings(input: AdminSettings): Promise<void> {
    if (USE_MOCK_ADMIN) {
      writeMockData("settings", input)
      return
    }
    const lockoutMatch = input.loginLockPolicy.match(/(\d+)\s*lần\s*\/\s*(\d+)/i)
    const resetMatch = input.resetLinkPolicy.match(/(\d+)/)
    const retentionMatch = input.auditRetention.match(/(\d+)/)
    await axiosClient.patch("/admin/settings", {
      general: {
        platformName: input.platformName,
        supportEmail: input.supportEmail,
        timezone: input.timezone,
        dateFormat: input.dateFormat,
        currency: input.currency,
        defaultLocale: input.language
      },
      security: {
        lockoutMaxAttempts: Number(lockoutMatch?.[1] ?? 5),
        lockoutWindowMinutes: Number(lockoutMatch?.[2] ?? 15),
        resetLinkTtlMinutes: Number(resetMatch?.[1] ?? 30),
        resetLinkSingleUse: input.resetLinkPolicy.includes("một lần"),
        auditRetentionMonths: Number(retentionMatch?.[1] ?? 12)
      },
      email: {
        senderName: input.emailSender,
        senderEmail: input.emailReplyTo
      }
    })
  },

  async getNotificationsPage(params: AdminNotificationQuery = {}): Promise<AdminPaginatedResponse<AdminNotification>> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.notifications(params)
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.max(1, params.pageSize ?? 6)
    if (USE_MOCK_ADMIN) {
      const search = normalizeSearchValue(params.search ?? "")
      const now = new Date("2026-11-05T23:59:59")
      const items = getMockNotifications().filter((notification) =>
        (!search || normalizeSearchValue(`${notification.title} ${notification.audience} ${notification.type}`).includes(search)) &&
        (!params.type || notification.type === params.type) &&
        (!params.time || params.time === "all" || (() => {
          const match = notification.sentAt.match(/^(\d{2})\/(\d{2})/)
          if (!match) return false
          const date = new Date(now.getFullYear(), Number(match[2]) - 1, Number(match[1]))
          const days = Math.floor((now.getTime() - date.getTime()) / 86400000)
          return params.time === "today" ? days === 0 : params.time === "7d" ? days < 7 : days < 30
        })()) &&
        (!params.status || notification.status === params.status)
      )
      return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize }
    }
    const { data } = await axiosClient.get<AdminPaginatedResponse<AdminNotification>>(
      "/admin/notifications",
      { params: { ...params, page, pageSize } }
    )
    return data
  },

  async getNotificationDetail(notificationId: string): Promise<AdminNotification> {
    if (!USE_MOCK_ADMIN) return adminLiveApi.notification(notificationId)
    if (USE_MOCK_ADMIN) {
      const notification = getMockNotifications().find((item) => item.id === notificationId)
      if (!notification) throw new Error(`Notification ${notificationId} was not found`)
      return notification
    }
    const { data } = await axiosClient.get<AdminNotification>(`/admin/notifications/${notificationId}`)
    return data
  },

  async updateNotification(notificationId: string, input: UpdateNotificationInput): Promise<void> {
    await adminApi.saveNotificationDraft(input, notificationId)
  },

  async createBusiness(input: CreateBusinessInput): Promise<void> {
    if (USE_MOCK_ADMIN) {
      const current = getMockBusinesses()
      writeMockData("businesses", [
        ...current,
        {
          name: input.name,
          owner: input.ownerName,
          subdomain: input.accessCode,
          plan: "Free",
          status: "Đang thử",
          subscriptionId: `TH${Date.now()}`,
          users: 1
        }
      ])
      return
    }
    await axiosClient.post("/admin/tenants", {
      name: input.name,
      subdomain: input.accessCode,
      email: input.ownerEmail,
      phone: input.phone || null,
      address: input.address || null,
      defaultBranchName: "Chi nhánh chính",
      owner: {
        name: input.ownerName,
        email: input.ownerEmail
      }
    })
  },

  async updateBusiness(
    businessId: string,
    input: UpdateBusinessInput
  ): Promise<void> {
    if (USE_MOCK_ADMIN) {
      writeMockData(
        "businesses",
        getMockBusinesses().map((business) =>
          business.subscriptionId === businessId
            ? {
                ...business,
                name: input.name,
                owner: input.ownerName,
                subdomain: input.accessCode
              }
            : business
        )
      )
      return
    }
    await axiosClient.patch(`/admin/tenants/${businessId}`, {
      name: input.name,
      subdomain: input.accessCode,
      email: input.ownerEmail || null,
      phone: input.phone || null,
      address: input.address || null
    })
  },

  async lockBusiness(
    businessId: string,
    input: LockBusinessInput
  ): Promise<void> {
    if (USE_MOCK_ADMIN) {
      writeMockData(
        "businesses",
        getMockBusinesses().map((business) =>
          business.subscriptionId === businessId
            ? { ...business, status: "Đã khóa" }
            : business
        )
      )
      return
    }
    await axiosClient.post(`/admin/tenants/${businessId}/suspend`, {
      reason: input.reason
    })
  },

  async reactivateBusiness(
    businessId: string,
    input: ReactivateBusinessInput = {}
  ): Promise<void> {
    if (USE_MOCK_ADMIN) {
      writeMockData(
        "businesses",
        getMockBusinesses().map((business) =>
          business.subscriptionId === businessId
            ? { ...business, status: "Hoạt động" }
            : business
        )
      )
      return
    }
    await axiosClient.post(`/admin/tenants/${businessId}/reactivate`, input)
  },

  async updatePlan(planId: string, input: UpdatePlanInput): Promise<void> {
    if (USE_MOCK_ADMIN) {
      writeMockData(
        "plans",
        getMockPlans().map((plan) =>
          plan.name === planId
            ? {
                ...plan,
                name: input.name,
                limits: [
                  `${input.maxBranches ?? 0} chi nhánh`,
                  `${input.maxUsers ?? 0} người dùng`,
                  `${input.maxProducts ?? 0} sản phẩm`,
                  `${input.storageGb ?? 0} GB lưu trữ`
                ]
              }
            : plan
        )
      )
      return
    }
    const plans = await adminApi.getPlans()
    const plan = plans.find((plan) => plan.id === planId || plan.code === planId || plan.name === planId)
    if (!plan?.id) throw new Error("Không tìm thấy gói dịch vụ cần cập nhật.")
    await axiosClient.patch(`/admin/plans/${encodeURIComponent(plan.id)}`, {
      name: input.name,
      description: input.description ?? null,
      priceMonthly: input.priceMonthly,
      status: input.status === "hidden" ? "hidden" : "active",
      quotas: {
        branches: input.maxBranches ?? 0,
        users: input.maxUsers ?? 0,
        products: input.maxProducts ?? 0,
        storageGb: input.storageGb ?? 0
      }
    })
  },

  async createPlan(input: CreatePlanInput): Promise<void> {
    if (USE_MOCK_ADMIN) {
      writeMockData("plans", [
        ...getMockPlans(),
        {
          name: input.name,
          price: "Theo cấu hình",
          limits: [
            `${input.maxBranches ?? 0} chi nhánh`,
            `${input.maxUsers ?? 0} người dùng`,
            `${input.maxProducts ?? 0} sản phẩm`,
            `${input.storageGb ?? 0} GB lưu trữ`
          ]
        }
      ])
      return
    }
    await axiosClient.post("/admin/plans", {
      code:
        input.name
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 30) || "plan",
      name: input.name,
      description: input.description ?? null,
      status: input.status === "hidden" ? "hidden" : "active",
      priceMonthly: input.priceMonthly ?? 0,
      quotas: {
        branches: input.maxBranches ?? 0,
        users: input.maxUsers ?? 0,
        products: input.maxProducts ?? 0,
        storageGb: input.storageGb ?? 0
      }
    })
  },

  async changeSubscriptionPlan(
    subscriptionId: string,
    input: ChangeSubscriptionPlanInput
  ): Promise<void> {
    if (USE_MOCK_ADMIN) {
      writeMockData(
        "subscriptions",
        getMockSubscriptions().map((subscription) =>
          subscription.id === subscriptionId
            ? { ...subscription, plan: input.plan }
            : subscription
        )
      )
      return
    }
    const plans = await adminApi.getPlans()
    const planCode = plans.find((plan) => plan.name === input.plan)?.code ?? input.plan
    const { data: check } = await axiosClient.post<{ allowed: boolean; blockingReason?: string }>(
      "/admin/subscriptions/change-plan/check", {
        tenantId: input.businessId, planCode, effectiveFrom: input.startsAt, expiresAt: input.endsAt
      }
    )
    if (!check.allowed) throw new Error(check.blockingReason || "Không thể đổi gói vì vượt hạn mức.")
    await axiosClient.post("/admin/subscriptions/change-plan", {
      tenantId: input.businessId,
      planCode,
      effectiveFrom: input.startsAt,
      expiresAt: input.endsAt,
      note: input.note
    })
  },

  async checkSubscriptionPlanChange(
    input: SubscriptionPlanCheckInput
  ): Promise<Record<string, unknown>> {
    const plans = await adminApi.getPlans()
    const planCode = plans.find((plan) => plan.name === input.plan)?.code ?? input.plan
    if (USE_MOCK_ADMIN) return { allowed: true }
    const { data } = await axiosClient.post<Record<string, unknown>>(
      "/admin/subscriptions/change-plan/check",
      {
        tenantId: input.businessId,
        planCode,
        effectiveFrom: input.startsAt,
        expiresAt: input.endsAt
      }
    )
    return data
  },

  async resyncSubscriptions(): Promise<void> {
    if (USE_MOCK_ADMIN) return
    await axiosClient.post("/admin/subscriptions/resync")
  },

  async createNotification(input: CreateNotificationInput): Promise<void> {
    await adminApi.saveNotificationDraft(input)
  },

  async retryJob(input: RetryJobInput): Promise<void> {
    if (!USE_MOCK_ADMIN) throw new Error("Chức năng này chưa có API quản trị trong Swagger.")
    if (USE_MOCK_ADMIN) {
      writeMockData(
        "jobs",
        getMockJobs().map((job) =>
          job.id === input.jobId
            ? {
                ...job,
                attempts: "1 / 3",
                createdAt: "Vừa thử lại",
                status: "retrying"
              }
            : job
        )
      )
      return
    }
    await axiosClient.post(`/admin/jobs/${input.jobId}/retry`)
  }
}
