export type AdminBusiness = {
  [x: string]: any
  name: string
  owner: string
  plan: string
  status: string
  subscriptionId: string
  users?: number
  subdomain: string
  code?: string
  branches?: {
    used: number
    limit: number
  }
}

export type AdminBusinessDetail = {
  ownerAccountId?: string
  id: string
  code?: string
  name: string
  subdomain: string
  address?: string
  phone?: string
  email?: string
  ownerName: string
  ownerEmail: string
  taxCode: string
  createdAt: string
  plan: string
  billingCycle: string
  price: string
  subscriptionStatus: string
  subscriptionNotice: string
  subscriptionId?: string
  subscriptionCode?: string
  subscriptionStartedAt?: string
  subscriptionExpiresAt?: string
  subscriptionDaysLeft?: number
}

export type AdminBusinessQuery = {
  search?: string
  status?: string
  plan?: string
  page?: number
  pageSize?: number
}

export type AdminTenantStatus = "active" | "trial" | "suspended" | "inactive"

export type AdminUser = {
  id?: string
  email?: string
  businessId?: string
  name: string
  organization: string
  role: string
  status: string
  lastLogin: string
}

export type AdminUserQuery = {
  search?: string
  role?: string
  status?: string
  page?: number
  pageSize?: number
}

export type AdminUserSession = {
  device: string
  location: string
  lastActive: string
  status: string
}

export type PlatformAdminRole = "super_admin" | "admin"
export type PlatformAdminStatus = "active" | "disabled"

export type PlatformAdmin = {
  id: string
  name: string
  email: string
  role: PlatformAdminRole
  status: PlatformAdminStatus
  createdAt: string
}

export type AdminsQuery = {
  search?: string
  role?: PlatformAdminRole
  status?: PlatformAdminStatus
  page?: number
  pageSize?: number
}

export type CreatePlatformAdminInput = {
  name: string
  email: string
  role: PlatformAdminRole
  password?: string
}

export type UpdatePlatformAdminInput = {
  role?: PlatformAdminRole
  status?: PlatformAdminStatus
}

export type AdminUserActivity = {
  action: string
  time: string
  source: string
}

export type AdminUserDetail = {
  user: AdminUser
  email: string
  phone: string
  sessions: AdminUserSession[]
  activities: AdminUserActivity[]
}

export type AdminBusinessUsersQuery = {
  search?: string
  role?: string
  status?: string
  page?: number
  pageSize?: number
}

export type AdminPaginatedResponse<T> = {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export type AdminPlan = {
  id?: string
  description?: string | null
  status?: "active" | "hidden"
  priceMonthly?: number
  code?: string
  name: string
  price: string
  limits: string[]
}

export type AdminSubscription = {
  code?: string
  businessId?: string
  planCode?: string
  billingCycle?: string
  id: string
  business: string
  plan: string
  cycle: string
  status: string
}

export type AdminSubscriptionQuery = {
  search?: string
  plan?: string
  status?: string
  cycle?: string
  page?: number
  pageSize?: number
}

export type AdminSubscriptionHistory = {
  time: string
  event: string
  plan: string
  effectiveAt: string
  actor: string
}

export type RecordSubscriptionPaymentInput = {
  amount: number
  method: "cash" | "transfer" | "card" | "e_wallet" | "cod" | "marketplace"
  periodStart: string
  periodEnd: string
  paidAt?: string
  note?: string
}

export type AdminSubscriptionDetail = AdminSubscription & {
  expiresOn?: string
  businessId: string
  price: string
  startsAt: string
  endsAt: string
  nextPayment: string
  history: AdminSubscriptionHistory[]
}

export type AdminJob = {
  id: string
  business: string
  errorCode: string
  attempts: string
  createdAt: string
  status: "pending" | "retrying" | "resolved"
}

export type AdminJobQuery = {
  search?: string
  status?: "pending" | "retrying" | "resolved"
  page?: number
  pageSize?: number
}

export type AdminJobAttempt = {
  attempt: string
  time: string
  result: string
  duration: string
}

export type AdminJobDetail = AdminJob & {
  businessId: string
  platform: string
  task: string
  reference: string
  errorMessage: string
  attemptsHistory: AdminJobAttempt[]
}

export type AdminLimit = {
  business: string
  plan: string
  branches: string
  users: string
  products: string
  storage: string
  alert: string
  detail: readonly { resource: string; percent: number; value: string }[]
}

export type AdminLimitQuery = {
  search?: string
  plan?: string
  alert?: string
  page?: number
  pageSize?: number
}

export type AdminService = {
  name: string
  status: string
  load: string
  updatedAt: string
}

export type AdminIntegration = {
  branch?: string
  statusCode?: string
  id: string
  business: string
  channel: string
  environment: string
  status: string
  lastSync: string
}

export type AdminIntegrationQuery = {
  search?: string
  channel?: string
  status?: string
  page?: number
  pageSize?: number
}

export type AdminIntegrationDetail = AdminIntegration & {
  stats?: { mappedSkus: number; totalSkus: number; jobsToday: number; jobsFailedToday: number }
  lastErrorMessage?: string | null
  endpoint: string
  shopName: string
  shopId: string
  internalBranch: string
  tokenStatus: string
  tokenExpiresAt: string
  scopes: readonly string[]
  inventorySync: string
  priceSync: string
  orderPolling: string
  connectedAt: string
  syncLogs: readonly {
    id: string
    type: string
    result: string
    errorMessage?: string
    createdAt: string
  }[]
  webhooks: readonly {
    id: string
    event: string
    status: string
    receivedAt: string
  }[]
}

export type AdminNotification = {
  audienceConfig?: AnnouncementAudience
  scheduledAt?: string | null
  recipientCount?: number
  id: string
  title: string
  audience: string
  type: string
  status: string
  sentAt: string
  content: string
}

export type AdminNotificationQuery = {
  search?: string
  type?: string
  time?: "all" | "today" | "7d" | "30d"
  status?: string
  page?: number
  pageSize?: number
}

export type UpdateNotificationInput = CreateNotificationInput

export type AdminAuditLog = {
  id: string
  time: string
  actor: string
  scope: string
  action: string
  target: string
  result: string
}

export type AdminAuditQuery = {
  tenantId?: string
  actorId?: string
  action?: string
  from?: string
  to?: string
  search?: string
  scope?: string
  result?: string
  page?: number
  pageSize?: number
}

export type AdminDashboard = {
  dailyTransactions?: readonly { date: string; orderCount: number; revenue: number }[]
  metrics: readonly { label: string; value: string; change: string }[]
  transactionBars: readonly number[]
  services: readonly { name: string; detail: string }[]
  attention: readonly {
    subject: string
    description: string
    status: string
    target: "jobs" | "business-detail"
    href?: string
    severity?: "warning" | "critical"
  }[]
}

export type CreateBusinessInput = {
  name: string
  accessCode: string
  taxCode?: string
  phone?: string
  address?: string
  ownerName: string
  ownerEmail: string
  ownerPhone?: string
}

export type UpdateBusinessInput = CreateBusinessInput

export type LockBusinessInput = {
  reason: string
  preserveData: boolean
}

export type ReactivateBusinessInput = {
  note?: string
}

export type SubscriptionPlanCheckInput = {
  businessId: string
  plan: string
  startsAt: string
  endsAt: string
}

export type UpdatePlanInput = {
  priceMonthly?: number
  name: string
  description?: string
  status?: string
  maxBranches?: number
  maxUsers?: number
  maxProducts?: number
  storageGb?: number
}

export type CreatePlanInput = UpdatePlanInput

export type ChangeSubscriptionPlanInput = {
  businessId: string
  plan: string
  startsAt: string
  endsAt: string
  note?: string
}

export type CreateNotificationInput = {
  saveAsDraft?: boolean
  audienceConfig?: AnnouncementAudience
  title: string
  audience: string
  plan?: string
  type: string
  content: string
  scheduledAt?: string
}

export type AnnouncementAudience =
  | { type: "all" }
  | { type: "plan"; planCodes: string[] }
  | { type: "integration_provider"; providers: string[] }
  | { type: "tenants"; tenantIds: string[] }

export type AdminSupportSession = {
  id: string
  code: string
  tenant: { id: string; code: string; name: string }
  admin: { id: string; name: string }
  reason: string
  accessMode: "read_only"
  status: "active" | "ended" | "expired"
  startedAt: string
  expiresAt: string
  endedAt?: string | null
}

export type AdminSupportSessionStart = AdminSupportSession & { accessToken: string }

export type RetryJobInput = {
  jobId: string
}

export type AdminSettings = {
  platformName: string
  supportEmail: string
  timezone: string
  dateFormat: string
  currency: string
  language: string
  loginLockPolicy: string
  resetLinkPolicy: string
  auditRetention: string
  emailSender: string
  emailReplyTo: string
  emailFooter: string
}
