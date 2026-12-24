import { Check } from "lucide-react"

export type OrderStep =
  | "new"
  | "confirmed"
  | "packing"
  | "shipping"
  | "delivered"
  | "cancelled"
  | "returned"

export type OrderAction =
  | "confirm"
  | "pack"
  | "ship"
  | "complete"
  | "return"
  | "cancel"

/** The step an order is at, from the status axes the orders list returns */
export const stepOfOrder = (
  orderStatus?: string,
  fulfillmentStatus?: string
): OrderStep => {
  const order = (orderStatus ?? "").toLowerCase()
  const fulfillment = (fulfillmentStatus ?? "").toLowerCase()
  if (order === "cancelled") return "cancelled"
  if (fulfillment === "returned") return "returned"
  if (
    order === "completed" ||
    fulfillment === "delivered" ||
    fulfillment === "fulfilled"
  )
    return "delivered"
  if (order === "new" || order === "draft" || order === "pending") return "new"
  if (fulfillment === "shipping") return "shipping"
  if (fulfillment === "packing") return "packing"
  return "confirmed"
}

/** Mirrors the server's `allowedActionsOf`: only the next step, and cancel while nothing has shipped */
const ACTIONS_BY_STEP: Record<OrderStep, OrderAction[]> = {
  new: ["confirm", "cancel"],
  confirmed: ["pack", "cancel"],
  packing: ["ship", "cancel"],
  shipping: ["complete"],
  delivered: ["return"],
  cancelled: [],
  returned: []
}

export const canDoAction = (step: OrderStep, action: OrderAction) =>
  ACTIONS_BY_STEP[step].includes(action)

/** The one button the row shows for the next step, if there is one */
export const nextActionOf = (
  step: OrderStep
): { action: OrderAction; label: string } | null => {
  switch (step) {
    case "new":
      return { action: "confirm", label: "Xác nhận đơn" }
    case "confirmed":
      return { action: "pack", label: "Đóng gói & In" }
    case "packing":
      return { action: "ship", label: "Giao đi & In" }
    case "shipping":
      return { action: "complete", label: "Xác nhận đã giao" }
    default:
      return null
  }
}

export const STEP_LABEL: Record<OrderStep, string> = {
  new: "Chờ xác nhận",
  confirmed: "Chờ đóng gói",
  packing: "Đã đóng gói, chờ giao đi",
  shipping: "Đang vận chuyển",
  delivered: "Đã giao thành công",
  cancelled: "Đã hủy",
  returned: "Đã hoàn trả"
}

const MILESTONES: { label: string; doneFrom: OrderStep[] }[] = [
  {
    label: "Xác nhận",
    doneFrom: ["confirmed", "packing", "shipping", "delivered"]
  },
  { label: "Đóng gói", doneFrom: ["packing", "shipping", "delivered"] },
  { label: "Giao đi", doneFrom: ["shipping", "delivered"] },
  { label: "Hoàn tất", doneFrom: ["delivered"] }
]

export function OrderStepper({
  step,
  compact = false
}: {
  step: OrderStep
  compact?: boolean
}) {
  if (step === "cancelled" || step === "returned") {
    return (
      <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
        {STEP_LABEL[step]}
      </span>
    )
  }
  const currentIndex = MILESTONES.findIndex((m) => !m.doneFrom.includes(step))
  return (
    <ol
      aria-label={`Tiến trình đơn hàng: ${STEP_LABEL[step]}`}
      className={`flex items-center ${compact ? "gap-0.5" : "flex-wrap gap-1"}`}
    >
      {MILESTONES.map((milestone, index) => {
        const done = currentIndex === -1 || index < currentIndex
        const current = index === currentIndex
        return (
          <li
            key={milestone.label}
            aria-current={current ? "step" : undefined}
            className={`flex items-center ${compact ? "gap-0.5" : "gap-1"}`}
          >
            <span
              title={milestone.label}
              className={`flex ${
                compact ? "h-3.5 w-3.5" : "h-4 w-4"
              } shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                done
                  ? "bg-[#16866f] text-white"
                  : current
                    ? "border-2 border-[#16866f] bg-white text-[#16866f]"
                    : "border border-slate-300 bg-white text-slate-400"
              }`}
            >
              {done ? <Check size={10} strokeWidth={3} /> : index + 1}
            </span>
            {!compact && (
              <span
                className={`text-[11px] ${
                  current
                    ? "font-semibold text-[#163d36]"
                    : done
                      ? "text-slate-600"
                      : "text-slate-400"
                }`}
              >
                {milestone.label}
              </span>
            )}
            {index < MILESTONES.length - 1 && (
              <span
                className={`h-px ${compact ? "w-1.5" : "w-3"} ${
                  done ? "bg-[#16866f]" : "bg-slate-200"
                }`}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}

export type ChannelTab = { id: string; label: string }

const ALL_CHANNEL_TABS: ChannelTab[] = [
  { id: "lazada", label: "Lazada" },
  { id: "shopee", label: "Shopee" },
  { id: "pos", label: "Tại cửa hàng" },
  { id: "website", label: "Website" }
]

/**
 * The channel tabs of the orders list for this shop: a marketplace shows only when the shop has a connection to it,
 * the counter always, and the website while its sales channel is not disabled or a WooCommerce store is connected. Before the lists arrive, or if
 * one fails, nothing is hidden.
 */
export const shopChannelTabs = (shop: {
  connectedProviders?: string[]
  salesChannels?: unknown
}): ChannelTab[] => {
  const { connectedProviders, salesChannels } = shop
  const list = Array.isArray(salesChannels)
    ? salesChannels
    : (salesChannels as { data?: unknown[] } | undefined)?.data ?? undefined
  return ALL_CHANNEL_TABS.filter((tab) => {
    if (tab.id === "lazada" || tab.id === "shopee") {
      return (
        !connectedProviders || connectedProviders.includes(tab.id.toUpperCase())
      )
    }
    if (tab.id === "website") {
      // a WooCommerce store is the shop's own website, so its orders are listed under this tab
      if (connectedProviders?.includes("WOOCOMMERCE")) return true
      if (!list) return true
      return (list as { type?: string; status?: string }[]).some(
        (row) => row.type === "website" && row.status !== "disabled"
      )
    }
    return true
  })
}
