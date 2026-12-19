import { gatewayClient } from "@/api/axios"

const API = "/insight/api/v1"
export type AppNotification = {
  id: string
  title?: string
  message?: string
  body?: string
  type?: string
  readAt?: string | null
  createdAt?: string
  metadata?: Record<string, unknown>
}

export const listNotifications = async (params: { page?: number; limit?: number; unread?: boolean } = {}) =>
  (await gatewayClient.get<{ data?: AppNotification[]; unreadCount?: number } | AppNotification[]>(`${API}/notifications`, { params })).data
export const getUnreadNotificationCount = async () =>
  (await gatewayClient.get<{ count?: number; unreadCount?: number }>(`${API}/notifications/unread-count`)).data
export const markNotificationRead = async (id: string) =>
  (await gatewayClient.post(`${API}/notifications/${encodeURIComponent(id)}/read`)).data
export const markAllNotificationsRead = async () =>
  (await gatewayClient.post(`${API}/notifications/read-all`)).data
export const registerNotificationDevice = async (input: { token: string; platform: "ios" | "android" | "web" }) =>
  (await gatewayClient.post(`${API}/device-tokens`, input)).data
export const removeNotificationDevice = async (token: string) =>
  (await gatewayClient.delete(`${API}/device-tokens/${encodeURIComponent(token)}`)).data

export type AuditLogItem = Record<string, unknown> & { id?: string; action?: string; actorName?: string; createdAt?: string }
export const listAuditLogs = async (params: { page?: number; limit?: number; from?: string; to?: string; action?: string; actorId?: string } = {}) =>
  (await gatewayClient.get<{ data?: AuditLogItem[]; pagination?: { total?: number } } | AuditLogItem[]>(`${API}/admin/audit-logs`, { params })).data
export const listAuditActions = async () =>
  (await gatewayClient.get<Array<{ action: string; count?: number }>>(`${API}/admin/audit-logs/actions`)).data

