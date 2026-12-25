import type { MarketplaceProvider } from "@/api/integration"

export type ChannelProviderInfo = {
  id: MarketplaceProvider
  name: string
  /** Short code shown in the connection card avatar */
  code: string
  /** Tailwind classes for the provider avatar/badge */
  badgeClassName: string
  /** One-line capability summary shown in the provider picker */
  summary: string
  /** OAuth authorization on the provider (Ủy quyền / Cấp lại quyền) */
  supportsOAuth: boolean
  /** Access token refresh (Gia hạn phiên kết nối) */
  supportsTokenRefresh: boolean
  /** Pushing available stock to the channel */
  supportsInventorySync: boolean
  /** Pulling the channel product list and auto-matching SKUs */
  supportsProductSync: boolean
  /** Webhook is registered on the store automatically on connect */
  autoWebhook: boolean
  /** Not offered for new connections; existing ones keep their controls */
  hidden?: boolean
}

export const CHANNEL_PROVIDERS: ChannelProviderInfo[] = [
  {
    id: "LAZADA",
    name: "Lazada",
    code: "LZD",
    badgeClassName: "bg-orange-50 text-orange-600",
    summary: "Nhận đơn hàng, đẩy tồn kho và ghép SKU; ủy quyền qua OAuth.",
    supportsOAuth: true,
    supportsTokenRefresh: true,
    supportsInventorySync: true,
    supportsProductSync: true,
    autoWebhook: false
  },
  {
    id: "SHOPEE",
    name: "Shopee",
    code: "SHP",
    badgeClassName: "bg-amber-50 text-amber-700",
    summary: "Nhận đơn hàng, đẩy tồn kho và ghép SKU; ủy quyền qua OAuth.",
    supportsOAuth: true,
    supportsTokenRefresh: true,
    supportsInventorySync: true,
    supportsProductSync: true,
    autoWebhook: false,
    hidden: true
  },
  {
    id: "WOOCOMMERCE",
    name: "WooCommerce",
    code: "WOO",
    badgeClassName: "bg-purple-50 text-purple-700",
    summary:
      "Nhận đơn hàng từ website qua webhook, đẩy tồn kho và nối SKU với sản phẩm; kết nối bằng khóa REST API.",
    supportsOAuth: false,
    supportsTokenRefresh: false,
    supportsInventorySync: true,
    supportsProductSync: true,
    autoWebhook: true
  }
]

export const OFFERED_PROVIDERS = CHANNEL_PROVIDERS.filter((p) => !p.hidden)

const UNKNOWN_PROVIDER: Omit<ChannelProviderInfo, "id" | "name" | "code"> = {
  badgeClassName: "bg-slate-100 text-slate-600",
  summary: "",
  supportsOAuth: false,
  supportsTokenRefresh: false,
  supportsInventorySync: false,
  supportsProductSync: false,
  autoWebhook: false
}

export function getChannelProvider(
  provider: MarketplaceProvider
): ChannelProviderInfo {
  return (
    CHANNEL_PROVIDERS.find((p) => p.id === provider) ?? {
      ...UNKNOWN_PROVIDER,
      id: provider,
      name: provider,
      code: String(provider).slice(0, 3)
    }
  )
}
