import { API_URL, GATEWAY_URL } from "@/config/env-config"
import { htmlResponseError, isHtmlResponse } from "./guards"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import Axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios"

type ApiErrorDetail = {
  property?: string
  message?: string
}

type ApiErrorBody = {
  message?: string | string[]
  details?: ApiErrorDetail[]
}

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (!Axios.isAxiosError<ApiErrorBody>(error)) {
    return error instanceof Error && error.message ? error.message : fallback
  }

  const body = error.response?.data
  const details = body?.details
    ?.map((detail) =>
      detail.property && detail.message
        ? `${detail.property}: ${detail.message}`
        : detail.message
    )
    .filter((message): message is string => Boolean(message))

  if (details?.length) return details.join(" · ")
  if (Array.isArray(body?.message)) return body.message.join(" · ")
  if (body?.message) return body.message
  if (error.response?.status) return `${fallback} (HTTP ${error.response.status})`
  return "Không thể kết nối đến máy chủ. Vui lòng thử lại."
}

export const axiosClient = Axios.create({ baseURL: API_URL })
export const gatewayClient = Axios.create({ baseURL: GATEWAY_URL })
// Use the same gateway host as platform, including when the web runs locally.
export const gatewayBaseURL = API_URL.replace(/\/platform\/api\/v1\/?$/, "")
const refreshClient = Axios.create({ baseURL: API_URL })

type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean
}

let refreshPromise: Promise<string | null> | null = null

const attachAuthInterceptors = (client: AxiosInstance) => {
  client.interceptors.request.use((config) => {
    const accessToken = useStoreAuth.getState().tokens?.accessToken

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`
    }

    return config
  })

  client.interceptors.response.use(
    (response) => (isHtmlResponse(response) ? Promise.reject(htmlResponseError(response.config.url)) : response),
    async (error) => {
      const config = error.config as RetryableRequestConfig | undefined
      const tokens = useStoreAuth.getState().tokens

      if (
        error.response?.status !== 401 ||
        !config ||
        config._retry ||
        config.url?.endsWith("/auth/refresh") ||
        config.url?.endsWith("/admin/auth/refresh") ||
        tokens?.isDemo ||
        !tokens?.refreshToken
      ) {
        return Promise.reject(error)
      }

      config._retry = true
      const refreshPath =
        tokens.authScope === "admin" ? "/admin/auth/refresh" : "/auth/refresh"

      refreshPromise ??= refreshClient
        .post<{
          accessToken: string
          refreshToken: string
          tokenExpires: number
        }>(refreshPath, { refreshToken: tokens.refreshToken })
        .then(({ data }) => {
          useStoreAuth.getState().setTokens({ ...tokens, ...data })
          return data.accessToken
        })
        .catch(() => {
          useStoreAuth.getState().clearTokens()
          return null
        })
        .finally(() => {
          refreshPromise = null
        })

      const accessToken = await refreshPromise

      if (!accessToken) {
        return Promise.reject(error)
      }

      config.headers.Authorization = `Bearer ${accessToken}`
      return client(config)
    }
  )
}

attachAuthInterceptors(axiosClient)
attachAuthInterceptors(gatewayClient)
