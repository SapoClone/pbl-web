import { gatewayClient } from "@/api/axios"
import { apiErrorCode, gotNoAnswer } from "@/api/error-code"

export type OrderApiItem = {
  id?: string
  sku: string
  skuCode?: string
  name: string
  productName?: string
  quantity: number
  unitPrice: number
  lineTotal: number
  variantId?: string | null
  variantName?: string | null
  discountAmount?: number
}

export type OrderChannelInfo = {
  id: string | null
  type: string
  name: string
  environment?: string | null
}

export type OrderShippingInfo = {
  method?: string | null
  addressText?: string | null
  providerName?: string | null
  trackingCode?: string | null
  status?: string | null
}

export type OrderApi = {
  id: string
  code: string
  branchId: string
  version?: number
  status: string
  paymentMethod: string
  customerName: string | null
  totalAmount: number
  itemCount: number
  createdBy: string
  createdAt: string
  items: OrderApiItem[]
  externalOrderCode?: string | null
  channel?: OrderChannelInfo
  shipping?: OrderShippingInfo | null
  customer?: {
    id?: string
    name?: string | null
    phoneMasked?: string | null
  } | null
  orderStatus?: string
  fulfillmentStatus?: string
  paymentStatus?: string
  allowedActions?: string[]
  exceptionCode?: string | null
  shippingFee?: number
  discountAmount?: number
  subtotal?: number
  paidAmount?: number
  dueAmount?: number
  changeAmount?: number
  payments?: OrderPaymentApi[]
  note?: string | null
}

export type OrderPaymentApi = {
  id: string
  method: string
  amount: number
  status: string
  paidAt: string
}

export type OrderHistoryApi = {
  data: Array<{
    at: string
    statusType: "order" | "fulfillment" | "payment"
    from: string | null
    to: string
    actor: string | null
    note: string | null
  }>
}

export type OrderPrintDataApi = {
  type: "receipt" | "packing_slip"
  paper: "80mm" | "58mm"
  store: { name: string | null; address: string | null }
  branch: { id: string; name: string | null }
  code: string
  printedAt: string
  time: string
  cashier: { id: string; name: string | null }
  customer: { id?: string | null; name?: string | null } | null
  shipping: OrderShippingInfo | null
  note: string | null
  lines: Array<{
    skuCode: string
    name: string
    variantName: string | null
    quantity: number
    unitPrice?: number
    discountAmount?: number
    lineTotal?: number
  }>
  totals?: {
    subtotal: number
    discountAmount: number
    shippingFee: number
    taxAmount: number
    totalAmount: number
    paidAmount: number
    dueAmount: number
    changeAmount: number
  }
  payments?: OrderPaymentApi[]
}

export type ShippingProviderApi = {
  id: string
  name: string
  type: string
  status: string
}

export type OrdersSummaryApi = {
  today: { total: number; completed: number }
  awaitingConfirmation: number
  inFulfillment: { packing: number; shipping: number }
  needsAction: {
    total: number
    skuUnmapped: number
    stockShortage: number
  }
  tabCounts: {
    all: number
    new: number
    confirmed: number
    packing: number
    shipping: number
    completed: number
    needsAction: number
  }
  latestException: {
    orderId: string
    code: string
    exceptionCode: string
    externalSku: string | null
    channelName: string | null
  } | null
}

export type OrdersPage = {
  data: OrderApi[]
  pagination: {
    currentPage: number
    totalPages: number
    totalRecords: number
    nextPage?: number
    previousPage?: number
  }
}

export type ListOrdersParams = {
  page?: number
  limit?: number
  branchId?: string
  customerId?: string
  q?: string
  tab?: "all" | "new" | "confirmed" | "packing" | "shipping" | "completed" | "needs_action" | "processing"
  orderStatus?: string
  paymentStatus?: string
  fulfillmentStatus?: string[]
  channel?: string | string[]
  sort?: "createdAt" | "totalAmount"
  order?: "asc" | "desc"
}

export type CreateOrderInput = {
  branchId: string
  paymentMethod: "cash" | "card" | "transfer" | "cod"
  customerName?: string
  items: Array<{
    sku: string
    name: string
    quantity: number
    unitPrice: number
  }>
}

export type PosShiftApi = {
  id: string
  code?: string
  branchId: string
  registerCode: string
  /** `PENDING_APPROVAL`: counted with a variance above the tolerance, waiting for a manager (pos.approve) */
  status: "OPEN" | "COUNTED" | "PENDING_APPROVAL" | "CLOSED"
  version?: number
  openingCash: number
  expectedCash?: number
  actualCash?: number | null
  varianceAmount?: number | null
  openedAt: string
  closedAt?: string | null
  note?: string | null
}

export const listOrders = async (params: ListOrdersParams = {}) => {
  const { data } = await gatewayClient.get<OrdersPage>("/sales/api/v1/orders", {
    params
  })
  return data
}

export const getOrdersSummary = async (branchId?: string) => {
  const { data } = await gatewayClient.get<OrdersSummaryApi>(
    "/sales/api/v1/orders/summary",
    { params: branchId ? { branchId } : undefined }
  )
  return data
}

export const getOrder = async (orderId: string) => {
  const { data } = await gatewayClient.get<OrderApi>(
    `/sales/api/v1/orders/${orderId}`
  )
  return data
}

export const getOrderHistory = async (orderId: string) => {
  const { data } = await gatewayClient.get<OrderHistoryApi>(
    `/sales/api/v1/orders/${orderId}/history`,
    { params: { view: "timeline" } }
  )
  return data
}

export const recordOrderPayment = async (
  orderId: string,
  input: {
    method: "cash" | "transfer" | "card" | "e_wallet" | "cod" | "marketplace"
    amount: number
    note?: string
  },
  idempotencyKey = crypto.randomUUID()
) => {
  const { data } = await gatewayClient.post<{
    payment: OrderPaymentApi
    paymentStatus: string
    paidAmount: number
    dueAmount: number
  }>(
    `/sales/api/v1/orders/${orderId}/payments`,
    input,
    { headers: { "Idempotency-Key": idempotencyKey } }
  )
  return data
}

export const getOrderPrintData = async (
  orderId: string,
  type: "receipt" | "packing_slip",
  paper: "80mm" | "58mm" = "80mm"
) => {
  const { data } = await gatewayClient.get<OrderPrintDataApi>(
    `/sales/api/v1/orders/${orderId}/print`,
    { params: { type, paper } }
  )
  return data
}

export const listShippingProviders = async () => {
  const { data } = await gatewayClient.get<{ data: ShippingProviderApi[] }>(
    "/sales/api/v1/shipping-providers"
  )
  return data.data
}

export const createOrder = async (input: CreateOrderInput) => {
  const { data } = await gatewayClient.post<OrderApi>(
    "/sales/api/v1/orders",
    input,
    { headers: { "Idempotency-Key": crypto.randomUUID() } }
  )
  return data
}

export const confirmOrder = async (
  orderId: string,
  input: { warehouseId?: string; version?: number } = {}
) => {
  const { data } = await gatewayClient.post<OrderApi>(
    `/sales/api/v1/orders/${orderId}/confirm`,
    input
  )
  return data
}

export const packOrder = async (orderId: string, version = 1) => {
  const { data } = await gatewayClient.post<OrderApi>(
    `/sales/api/v1/orders/${orderId}/pack`,
    { version }
  )
  return data
}

export const shipOrder = async (
  orderId: string,
  input: {
    version: number
    trackingCode?: string | null
    shippingProviderId?: string
  }
) => {
  const { data } = await gatewayClient.post<OrderApi>(
    `/sales/api/v1/orders/${orderId}/ship`,
    input
  )
  return data
}

export const completeOrder = async (orderId: string, version = 1) => {
  const { data } = await gatewayClient.post<OrderApi>(
    `/sales/api/v1/orders/${orderId}/complete`,
    { version }
  )
  return data
}

export const cancelOrder = async (
  orderId: string,
  input: { reason?: string; version?: number } = {}
) => {
  const { data } = await gatewayClient.post<OrderApi>(
    `/sales/api/v1/orders/${orderId}/cancel`,
    input
  )
  return data
}

export const createOrderReturn = async (
  orderId: string,
  input: {
    items: Array<{ orderItemId: string; quantity: number }>
    reason?: string
    restock?: boolean
    refund?: {
      method: "cash" | "transfer" | "card" | "e_wallet"
      amount: number
    }
  }
) => {
  const { data } = await gatewayClient.post(
    `/sales/api/v1/orders/${orderId}/returns`,
    input
  )
  return data
}

export const exportOrdersCsv = async (params: ListOrdersParams = {}) => {
  const { data } = await gatewayClient.get<Blob>(
    "/sales/api/v1/orders/export",
    {
      params,
      responseType: "blob"
    }
  )
  return data
}

export const getActivePosShift = async (branchId?: string) => {
  try {
    const { data } = await gatewayClient.get<PosShiftApi | null>(
      "/sales/api/v1/pos/shifts/active",
      { params: branchId ? { branchId } : undefined }
    )
    return data
  } catch (error) {
    // the cashier has no open shift: the API answers 404 SHIFT_NOT_OPEN
    if (apiErrorCode(error) === "SHIFT_NOT_OPEN") return null
    throw error
  }
}

/** An open shift of a branch (the drawer is shared: any cashier may sell into it) */
export type AvailablePosShift = {
  id: string
  code: string
  branchId: string
  register: { id: string | null; code: string }
  opener: { id: string }
  openedAt: string
  plannedEndAt: string | null
}

export const listAvailablePosShifts = async (branchId?: string) => {
  const { data } = await gatewayClient.get<{ data: AvailablePosShift[] }>(
    "/sales/api/v1/pos/shifts/available",
    { params: branchId ? { branchId } : undefined }
  )
  return data.data
}

export type PosCheckoutInput = {
  branchId: string
  /** A POS sale belongs to an open shift of its branch */
  shiftId: string
  customerId?: string
  customerName?: string
  /** `expectedUnitPrice`: the price the cashier saw; the sale is refused (`PRICE_CHANGED`) if it no longer holds */
  lines: Array<{ variantId: string; qty: number; expectedUnitPrice?: number }>
  orderDiscountType?: "FIXED" | "PERCENT"
  orderDiscountValue?: number
  couponCode?: string
  /** One payment settles the whole sale: the server prices it (discounts, coupon) and takes the exact total */
  paymentMethod: "CASH" | "CARD" | "BANK_TRANSFER" | "COD"
  /** Cash handed over (at least the total): the answer carries the change */
  tenderedCash?: number
  note?: string
}

/** The server's own price of each line at a branch, by the rule checkout applies */
export const quotePos = async (input: { branchId: string; lines: Array<{ variantId: string; qty: number }> }) => {
  const { data } = await gatewayClient.post<{ lines: Array<{ variantId: string; unitPrice: number }> }>(
    "/sales/api/v1/pos/quote",
    input
  )
  return data
}

export type PosCheckoutResult = {
  checkoutId: string
  orderId: string
  orderCode: string
  state: string
  paymentStatus: string
  fulfillmentStatus: string
  shiftId: string
  tenders?: {
    tenders: Array<{ method: string; amount: number; tenderedCash?: number; changeDue?: number }>
  }
}

/** The POS sale: stock, payment and the drawer in one call (a retry with the same key returns the first sale) */
/** The last sale whose answer never came: paying for the same cart again must finish it, not sell twice */
let unanswered: { body: string; key: string } | null = null

/**
 * The gateway stops waiting after 15 seconds while the server finishes the sale. One sale keeps one idempotency key,
 * so asking again returns that same sale.
 */
export const posCheckout = async (input: PosCheckoutInput) => {
  const body = JSON.stringify(input)
  const key = unanswered?.body === body ? unanswered.key : crypto.randomUUID()
  unanswered = null
  for (let attempt = 1; ; attempt += 1) {
    try {
      const { data } = await gatewayClient.post<PosCheckoutResult>(
        "/sales/api/v1/pos/checkout",
        input,
        { headers: { "Idempotency-Key": key } }
      )
      return data
    } catch (error) {
      if (!gotNoAnswer(error)) throw error
      if (attempt === 3) {
        unanswered = { body, key }
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
  }
}

const salesErrorMessages: Record<string, string> = {
  PRICE_CHANGED: "Giá vừa thay đổi. Hãy kiểm tra lại tổng tiền rồi thanh toán lại.",
  SHIFT_REQUIRED: "Chưa có ca thu ngân đang mở ở chi nhánh này. Hãy mở ca trước khi bán.",
  SHIFT_NOT_OPEN: "Bạn chưa có ca thu ngân đang mở.",
  SHIFT_NOT_FOUND: "Ca thu ngân không còn tồn tại hoặc đã đóng. Hãy chọn lại ca.",
  SHIFT_ALREADY_OPEN: "Quầy này đã có ca đang mở. Hãy bán vào ca đó hoặc kết ca trước.",
  INSUFFICIENT_STOCK: "Không đủ tồn khả dụng ở kho bán hàng của chi nhánh.",
  COUPON_INVALID: "Mã giảm giá không hợp lệ hoặc đã hết hiệu lực.",
  ORDER_INVALID_STATE:
    "Đơn hàng không ở trạng thái cho phép thao tác này (ví dụ: đơn chưa xác nhận thì cần xác nhận trước khi đóng gói). Hãy tải lại danh sách để xem trạng thái mới nhất.",
  RESOURCE_VERSION_CONFLICT:
    "Đơn hàng vừa được cập nhật ở nơi khác. Hãy tải lại danh sách rồi thử lại.",
  VARIANCE_REASON_REQUIRED: "Chênh lệch kiểm quỹ vượt dung sai: hãy chọn lý do chênh lệch."
}

/** A message for a failed sales call: the known codes in Vietnamese, else the server's message, else `fallback` */
export const salesErrorMessage = (error: unknown, fallback: string): string => {
  const code = apiErrorCode(error)
  if (code && salesErrorMessages[code]) return salesErrorMessages[code]
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

export const openPosShift = async (input: {
  branchId: string
  registerCode?: string
  openingCash: number
  note?: string
}) => {
  const { data } = await gatewayClient.post<PosShiftApi>(
    "/sales/api/v1/pos/shifts/open",
    {
      registerCode: "REG-01",
      ...input
    }
  )
  return data
}

export const closePosShift = async (
  shiftId: string,
  input: {
    actualCash: number
    version?: number
    reason?: string
    note?: string
  }
) => {
  const { data } = await gatewayClient.post<PosShiftApi>(
    `/sales/api/v1/pos/shifts/${shiftId}/close`,
    input
  )
  return data
}
