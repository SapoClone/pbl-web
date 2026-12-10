import { axiosClient } from "./axios"
import type { AuthTokens } from "./auth.types"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

export type { AuthTokens } from "./auth.types"

export type Credentials = {
  email: string
  password: string
}

export type Registration = Credentials & {
  name?: string
}

export const isDemoCredentials = ({ email, password }: Credentials) =>
  email.trim().toLowerCase() === "test1@gmail.com" &&
  password === "123456"

export const createDemoTokens = (): AuthTokens => ({
  userId: "demo-admin",
  accessToken: "demo-access-token",
  refreshToken: "demo-refresh-token",
  tokenExpires: Date.now() + 24 * 60 * 60 * 1000,
  isDemo: true,
  tenantId: "demo-tenant",
  tenants: [{ id: "demo-tenant", name: "Cửa hàng demo", role: "owner" }]
})

export const login = async (credentials: Credentials & { tenantId?: string }) => {
  const { data } = await axiosClient.post<AuthTokens>(
    "/auth/email/login",
    {
      email: credentials.email.trim(),
      password: credentials.password,
      tenantId: credentials.tenantId
    }
  )
  return data
}

type AdminAuthResponse = Omit<AuthTokens, "userId" | "tenants"> & {
  admin?: Record<string, unknown>
}

export const adminLogin = async (credentials: Credentials) => {
  const { data } = await axiosClient.post<AdminAuthResponse>(
    "/admin/auth/login",
    {
      email: credentials.email.trim(),
      password: credentials.password
    }
  )

  return {
    ...data,
    userId:
      typeof data.admin?.id === "string"
        ? data.admin.id
        : credentials.email.trim().toLowerCase(),
    authScope: "admin" as const,
    tenants: []
  }
}

export const register = async (credentials: Registration) => {
  const { data } = await axiosClient.post<{ userId: string }>(
    "/auth/email/register",
    {
      email: credentials.email.trim(),
      password: credentials.password,
      ...(credentials.name?.trim() ? { name: credentials.name.trim() } : {})
    }
  )
  return data
}

export const requestPasswordReset = async (email: string) => {
  const { data } = await axiosClient.post<{ message: string }>(
    "/auth/forgot-password",
    { email }
  )
  return data
}

export const resetPassword = async (token: string, password: string) => {
  const { data } = await axiosClient.post<{ message: string }>(
    "/auth/reset-password",
    { token, password }
  )
  return data
}

export const logout = async () => {
  const authScope = useStoreAuth.getState().tokens?.authScope
  await axiosClient.post(
    authScope === "admin" ? "/admin/auth/logout" : "/auth/logout"
  )
}

export const switchTenant = async (tenantId: string) => {
  const { data } = await axiosClient.post<AuthTokens>("/auth/switch-tenant", {
    tenantId
  })
  return data
}
