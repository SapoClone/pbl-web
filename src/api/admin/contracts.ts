export type AdminList<T> = {
  data: T[]
  pagination?: { currentPage: number; totalPages?: number; totalRecords: number }
}

export async function allAdminPages<T>(fetchPage: (page: number) => Promise<AdminList<T>>) {
  const items: T[] = []
  for (let page = 1; ; page += 1) {
    const response = await fetchPage(page)
    items.push(...response.data)
    if (!response.data.length || !response.pagination ||
      items.length >= response.pagination.totalRecords ||
      (response.pagination.totalPages !== undefined && page >= response.pagination.totalPages)) break
  }
  return items
}

export function adminDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Không thời hạn"
}

export type SubscriptionResponse = {
  id: string; code: string
  tenant: { id: string; code: string; name: string }
  plan: { code: string; name: string; priceMonthly?: number }
  billingCycle: string; startedAt: string; expiresAt: string | null
  status: string; isExpiringSoon: boolean
  history?: SubscriptionEventResponse[]
}
export type SubscriptionEventResponse = {
  createdAt: string; eventType: string; planCode: string
  effectiveUntil: string | null; actor: { type: string; name: string | null }
}
export const subscriptionStatusLabel = (value: SubscriptionResponse) => {
  if (value.status === "expired") return "Đã hết hạn"
  if (value.status === "cancelled") return "Đã hủy"
  if (value.status === "past_due") return "Quá hạn thanh toán"
  if (value.isExpiringSoon) return "Sắp hết hạn"
  if (value.status === "trialing") return "Đang thử"
  return "Hoạt động"
}
export const subscriptionToRow = (value: SubscriptionResponse) => ({
  id: value.id, code: value.code, businessId: value.tenant.id,
  business: value.tenant.name, plan: value.plan.name, planCode: value.plan.code,
  billingCycle: value.billingCycle,
  cycle: `${adminDate(value.startedAt)} – ${adminDate(value.expiresAt)}`,
  status: subscriptionStatusLabel(value)
})
const eventLabels: Record<string, string> = {
  created: "Tạo thuê bao", plan_changed: "Đổi gói", renewed: "Gia hạn",
  expired: "Hết hạn", payment_recorded: "Ghi nhận thanh toán",
  cancelled: "Hủy thuê bao"
}
export const subscriptionEventToRow = (value: SubscriptionEventResponse) => ({
  time: adminDate(value.createdAt), event: eventLabels[value.eventType] ?? value.eventType,
  plan: value.planCode, effectiveAt: adminDate(value.effectiveUntil),
  actor: value.actor.name ?? (value.actor.type === "system" ? "Hệ thống" : value.actor.type)
})

export const unavailableAdminScreens = new Set<string>(["jobs", "job-detail", "monitoring"])
