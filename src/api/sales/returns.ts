import { gatewayClient } from "@/api/axios"

export type OrderReturnStatus =
  | "REQUESTED"
  | "APPROVED"
  | "RECEIVED"
  | "REFUND_REQUESTED"
  | "COMPLETED"
  | "REJECTED"

export type OrderReturnApi = {
  id: string
  code: string
  status: OrderReturnStatus
  totalRefundAmount: number
  inventoryReceiptId: string | null
  note: string | null
  createdAt: string
  items: Array<{
    orderItemId: string
    skuCode: string
    productName: string
    returnQty: string | number
    refundAmount: number
    disposition?: string
  }>
  refundRequests: Array<{ id: string; amount: number; method: string; status: string }>
}

const RETURNS = "/sales/api/v1/returns"
const idempotency = () => ({ headers: { "Idempotency-Key": crypto.randomUUID() } })

export const listOrderReturns = async (orderId: string) =>
  (await gatewayClient.get<Array<Pick<OrderReturnApi, "id" | "status">>>(RETURNS, { params: { orderId } })).data

export const getOrderReturn = async (id: string) =>
  (await gatewayClient.get<OrderReturnApi>(`${RETURNS}/${id}`)).data

/** Every return of an order with its lines and refunds, newest first (the list endpoint has no lines) */
export const listOrderReturnDetails = async (orderId: string) =>
  Promise.all((await listOrderReturns(orderId)).map((row) => getOrderReturn(row.id)))

export const rejectOrderReturn = async (id: string, reason: string) =>
  (await gatewayClient.post<OrderReturnApi>(`${RETURNS}/${id}/reject`, { reason })).data

/**
 * What is left to do for a return: approve it, put the goods back, give the money back. Every step is safe to repeat,
 * so a return that stopped half way (no open shift for the cash) is finished by calling this again.
 */
export const settleOrderReturn = async (ret: OrderReturnApi, method: "CASH" | "BANK_TRANSFER") => {
  await gatewayClient.post(`${RETURNS}/${ret.id}/approve`)
  if (ret.status !== "COMPLETED") await gatewayClient.post(`${RETURNS}/${ret.id}/receive`, {})
  if (ret.refundRequests.length === 0 && ret.totalRefundAmount > 0)
    await gatewayClient.post(`${RETURNS}/${ret.id}/refund-request`, { method }, idempotency())
  return getOrderReturn(ret.id)
}
