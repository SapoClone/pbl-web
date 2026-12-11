import axios from "axios"
import { gatewayClient } from "@/api/axios"
import type { ChannelConnection } from "./lazada"

export type ConnectWooCommerceInput = {
  siteUrl: string
  consumerKey: string
  consumerSecret: string
  shopName?: string
  branchId: string
  warehouseId?: string
}

export type WooCommerceFormValues = {
  siteUrl: string
  consumerKey: string
  consumerSecret: string
  shopName: string
  branchId: string
  warehouseId: string
}

export type WooCommerceFieldErrors = Partial<
  Record<"siteUrl" | "consumerKey" | "consumerSecret" | "branchId", string>
>

export function validateWooCommerceForm(
  values: WooCommerceFormValues
): WooCommerceFieldErrors {
  const errors: WooCommerceFieldErrors = {}
  const siteUrl = values.siteUrl.trim()
  let parsed: URL | null = null
  try {
    parsed = new URL(siteUrl)
  } catch {
    parsed = null
  }
  if (!siteUrl || !parsed) {
    errors.siteUrl = "Vui lòng nhập địa chỉ website hợp lệ, ví dụ https://shop.example.com."
  } else if (parsed.protocol !== "https:") {
    errors.siteUrl = "Địa chỉ website phải dùng https://."
  }
  if (!values.consumerKey.trim().startsWith("ck_")) {
    errors.consumerKey = "Consumer key phải bắt đầu bằng ck_."
  }
  if (!values.consumerSecret.trim().startsWith("cs_")) {
    errors.consumerSecret = "Consumer secret phải bắt đầu bằng cs_."
  }
  if (!values.branchId) {
    errors.branchId = "Vui lòng chọn chi nhánh nhận đơn hàng."
  }
  return errors
}

export function buildConnectWooCommerceInput(
  values: WooCommerceFormValues
): ConnectWooCommerceInput {
  return {
    siteUrl: values.siteUrl.trim(),
    consumerKey: values.consumerKey.trim(),
    consumerSecret: values.consumerSecret.trim(),
    ...(values.shopName.trim() ? { shopName: values.shopName.trim() } : {}),
    branchId: values.branchId,
    ...(values.warehouseId ? { warehouseId: values.warehouseId } : {})
  }
}

/** Maps backend errors to Vietnamese messages. Never includes request data. */
export function mapWooCommerceError(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return "Không thể kết nối WooCommerce. Vui lòng thử lại."
  }
  const status = error.response?.status
  const data = error.response?.data as
    | { message?: string | string[]; errorCode?: string; code?: string }
    | undefined
  const raw = (
    Array.isArray(data?.message) ? data.message.join(" ") : data?.message ?? ""
  ).toLowerCase()
  const code = (data?.errorCode ?? data?.code ?? "").toLowerCase()
  const hint = `${raw} ${code}`

  if (status === 401) {
    return "Consumer key hoặc consumer secret không đúng. Hãy kiểm tra lại khóa REST API (quyền Read/Write) trong WooCommerce."
  }
  if (status === 503) {
    if (/webhook|base.?url|public/.test(hint)) {
      return "Hệ thống chưa cấu hình địa chỉ nhận webhook (webhook base URL). Vui lòng liên hệ quản trị viên."
    }
    return "Không tìm thấy WooCommerce REST API trên website. Hãy kiểm tra Settings → Permalinks (không dùng Plain) và đảm bảo REST API không bị tắt."
  }
  if (status === 422) {
    if (/currency|vnd/.test(hint)) {
      return "Tiền tệ của cửa hàng phải là VND (Việt Nam Đồng). Hãy đổi trong WooCommerce → Settings → General."
    }
    if (/https/.test(hint)) {
      return "Địa chỉ website phải dùng https://."
    }
    if (/private|public|internal|local|address|host/.test(hint)) {
      return "Địa chỉ website phải là tên miền công khai (không chấp nhận địa chỉ nội bộ/localhost)."
    }
    return "Thông tin cửa hàng không hợp lệ: website phải dùng https, địa chỉ công khai và tiền tệ VND."
  }
  if (status === 409) {
    return "Cửa hàng WooCommerce này đã được kết nối."
  }
  if (status === 403) {
    return "Bạn không có quyền kết nối kênh bán hàng."
  }
  return "Không thể kết nối WooCommerce. Vui lòng thử lại sau."
}

export const connectWooCommerce = async (input: ConnectWooCommerceInput) => {
  const { data } = await gatewayClient.post<ChannelConnection>(
    "/integration/api/v1/integrations/connections/woocommerce",
    input
  )
  return data
}
