export type AuthTokens = {
  userId: string
  accessToken: string
  refreshToken: string
  tokenExpires: number
  authScope?: "tenant" | "admin"
  admin?: Record<string, unknown>
  isDemo?: boolean
  tenantId?: string | null
  tenants?: Array<{
    id: string
    name: string
    subdomain?: string
    role?: string
    roleId?: string
    roleName?: string
  }>
}