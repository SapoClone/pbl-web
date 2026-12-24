import type { OrderApi, OrderApiItem } from "@/api/sales/orders"
import type { OrderReturnApi } from "@/api/sales/returns"

export type ReturnableLine = OrderApiItem & {
  id: string
  returned: number
  refunded: number
  returnable: number
}

export const returnableLines = (
  order: OrderApi | undefined,
  returns: OrderReturnApi[]
): ReturnableLine[] =>
  (order?.items ?? []).flatMap((item) => {
    if (!item.id) return []
    const past = returns
      .filter((r) => r.status !== "REJECTED")
      .flatMap((r) => r.items)
      .filter((r) => r.orderItemId === item.id)
    const returned = past.reduce((sum, r) => sum + Number(r.returnQty), 0)
    return [
      {
        ...item,
        id: item.id,
        returned,
        refunded: past.reduce((sum, r) => sum + r.refundAmount, 0),
        returnable: Math.max(0, item.quantity - returned)
      }
    ]
  })

/** The server's rule: a share of what was paid for the line; the last units take what is left, so no đồng is lost */
export const lineRefund = (line: ReturnableLine, quantity: number): number => {
  if (quantity <= 0) return 0
  const left = Math.max(0, line.lineTotal - line.refunded)
  return quantity >= line.returnable
    ? left
    : Math.min(left, Math.round((line.lineTotal * quantity) / line.quantity))
}

/** Money of the order that has not been given back yet: a refund can never be more */
export const refundableMoney = (order: OrderApi | undefined, returns: OrderReturnApi[]): number => {
  const requested = returns.flatMap((r) => r.refundRequests).reduce((sum, r) => sum + r.amount, 0)
  const refunds = (order?.payments ?? []).reduce((sum, p) => sum + Math.max(0, -p.amount), 0)
  return Math.max(0, (order?.paidAmount ?? 0) - requested - refunds)
}
