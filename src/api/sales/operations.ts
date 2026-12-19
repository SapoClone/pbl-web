import { gatewayClient } from "@/api/axios"

const SALES = "/sales/api/v1"
const idem = () => ({ headers: { "Idempotency-Key": crypto.randomUUID() } })
export type SalesRecord = Record<string, unknown> & { id?: string; code?: string; status?: string }
export type SalesList<T = SalesRecord> = T[] | { data?: T[]; pagination?: { total?: number } }

export const listSalesReturns = async (params: Record<string, unknown> = {}) => (await gatewayClient.get<SalesList>(`${SALES}/returns`, { params })).data
export const createSalesReturn = async (input: SalesRecord) => (await gatewayClient.post(`${SALES}/returns`, input, idem())).data
export const getSalesReturn = async (id: string) => (await gatewayClient.get<SalesRecord>(`${SALES}/returns/${id}`)).data
export const approveSalesReturn = async (id: string) => (await gatewayClient.post(`${SALES}/returns/${id}/approve`)).data
export const rejectSalesReturn = async (id: string, reason: string) => (await gatewayClient.post(`${SALES}/returns/${id}/reject`, { reason })).data
export const receiveSalesReturn = async (id: string, input: SalesRecord = {}) => (await gatewayClient.post(`${SALES}/returns/${id}/receive`, input)).data
export const requestSalesReturnRefund = async (id: string, input: SalesRecord) => (await gatewayClient.post(`${SALES}/returns/${id}/refund-request`, input, idem())).data

export const listOrderFulfillments = async (orderId: string) => (await gatewayClient.get<SalesList>(`${SALES}/orders/${orderId}/fulfillments`)).data
export const createOrderFulfillment = async (orderId: string, input: SalesRecord) => (await gatewayClient.post(`${SALES}/orders/${orderId}/fulfillments`, input, idem())).data
export const confirmFulfillment = async (fulfillmentId: string, input: SalesRecord = {}) => (await gatewayClient.post(`${SALES}/fulfillments/${fulfillmentId}/confirm`, input)).data

export const quotePosOrder = async (input: SalesRecord) => (await gatewayClient.post<SalesRecord>(`${SALES}/pos/quote`, input)).data
export const createPosDraft = async (input: SalesRecord) => (await gatewayClient.post<SalesRecord>(`${SALES}/pos/drafts`, input, idem())).data
export const listPosDrafts = async (params: Record<string, unknown> = {}) => (await gatewayClient.get<SalesList>(`${SALES}/pos/drafts`, { params })).data
export const updatePosDraft = async (id: string, input: SalesRecord) => (await gatewayClient.patch<SalesRecord>(`${SALES}/pos/drafts/${id}`, input)).data
export const deletePosDraft = async (id: string) => (await gatewayClient.delete(`${SALES}/pos/drafts/${id}`)).data
export const getPosCheckout = async (id: string) => (await gatewayClient.get<SalesRecord>(`${SALES}/pos/checkouts/${id}`)).data
export const reconcilePosCheckouts = async (input: SalesRecord = {}) => (await gatewayClient.post(`${SALES}/pos/checkouts/reconcile`, input)).data
export const retryPosCheckout = async (id: string) => (await gatewayClient.post(`${SALES}/pos/checkouts/${id}/retry`, {}, idem())).data
export const confirmPosCheckoutPayment = async (id: string, input: SalesRecord) => (await gatewayClient.post(`${SALES}/pos/checkouts/${id}/confirm-payment`, input, idem())).data
export const cancelPosCheckout = async (id: string, input: SalesRecord = {}) => (await gatewayClient.post(`${SALES}/pos/checkouts/${id}/cancel`, input)).data

export const listSalesChannels = async () => (await gatewayClient.get<SalesList>(`${SALES}/sales-channels`)).data
export const createSalesChannel = async (input: SalesRecord) => (await gatewayClient.post(`${SALES}/sales-channels`, input)).data
export const updateSalesChannel = async (id: string, input: SalesRecord) => (await gatewayClient.patch(`${SALES}/sales-channels/${id}`, input)).data
export const listRegisters = async (params: { branchId: string }) => (await gatewayClient.get<SalesList>(`${SALES}/registers`, { params })).data
export const createRegister = async (input: SalesRecord) => (await gatewayClient.post(`${SALES}/registers`, input)).data
export const updateRegister = async (id: string, input: SalesRecord) => (await gatewayClient.patch(`${SALES}/registers/${id}`, input)).data
export const listStaffSales = async (params: Record<string, unknown> = {}) => (await gatewayClient.get<SalesList>(`${SALES}/staff-sales`, { params })).data
export const getStaffSalesProducts = async (staffId: string, params: Record<string, unknown> = {}) => (await gatewayClient.get<SalesList>(`${SALES}/staff-sales/${staffId}/products`, { params })).data

export const listPosShifts = async (params: Record<string, unknown> = {}) => (await gatewayClient.get<SalesList>(`${SALES}/pos/shifts`, { params })).data
export const getPosShift = async (id: string) => (await gatewayClient.get<SalesRecord>(`${SALES}/pos/shifts/${id}`)).data
export const updatePosShift = async (id: string, input: SalesRecord) => (await gatewayClient.patch(`${SALES}/pos/shifts/${id}`, input)).data
export const countPosShift = async (id: string, input: SalesRecord) => (await gatewayClient.post(`${SALES}/pos/shifts/${id}/count`, input)).data
export const approvePosShiftClose = async (id: string, input: SalesRecord = {}) => (await gatewayClient.post(`${SALES}/pos/shifts/${id}/approve-close`, input)).data
export const rejectPosShiftClose = async (id: string, reason: string) => (await gatewayClient.post(`${SALES}/pos/shifts/${id}/reject-close`, { reason })).data
export const addPosShiftCashEntry = async (id: string, input: SalesRecord) => (await gatewayClient.post(`${SALES}/pos/shifts/${id}/cash-entries`, input, idem())).data
export const listCashShortages = async (params: Record<string, unknown> = {}) => (await gatewayClient.get<SalesList>(`${SALES}/cash-shortages`, { params })).data
export const getCashSettings = async () => (await gatewayClient.get<SalesRecord>(`${SALES}/cash-settings`)).data
export const updateCashSettings = async (input: SalesRecord) => (await gatewayClient.patch(`${SALES}/cash-settings`, input)).data
