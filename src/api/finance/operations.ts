import { gatewayClient } from "@/api/axios"

const FINANCE = "/finance/api/v1/finance"
const idem = () => ({ headers: { "Idempotency-Key": crypto.randomUUID() } })

export type FinanceRecord = Record<string, unknown> & { id?: string; code?: string; status?: string }
export type FinanceList<T = FinanceRecord> = T[] | { data?: T[]; pagination?: { total?: number } }

const get = async <T>(path: string, params?: Record<string, unknown>) =>
  (await gatewayClient.get<T>(`${FINANCE}${path}`, { params })).data
const post = async <T>(path: string, body?: unknown, idempotent = false) =>
  (await gatewayClient.post<T>(`${FINANCE}${path}`, body ?? {}, idempotent ? idem() : undefined)).data

export const listCashbookCategories = (direction?: "RECEIPT" | "EXPENSE") => get<FinanceList>("/cashbook/categories", direction ? { direction } : undefined)
export const createCashbookCategory = (input: { code: string; name: string; direction: "RECEIPT" | "EXPENSE"; glAccountCode?: string }) => post("/cashbook/categories", input)
export const listCashbookEntries = (params: Record<string, unknown> = {}) => get<FinanceList>("/cashbook/entries", params)
export const getCashbookEntry = (id: string) => get<FinanceRecord>(`/cashbook/entries/${id}`)
export const exportCashbookEntries = async (params: Record<string, unknown> = {}) => (await gatewayClient.get<Blob>(`${FINANCE}/cashbook/export`, { params, responseType: "blob" })).data
export const createCashbookReceipt = (input: FinanceRecord) => post("/cashbook/receipts", input, true)
export const createCashbookExpense = (input: FinanceRecord) => post("/cashbook/expenses", input, true)
export const approveCashbookEntry = (id: string) => post(`/cashbook/entries/${id}/approve`)
export const postCashbookEntry = (id: string) => post(`/cashbook/entries/${id}/post`, {}, true)
export const reverseCashbookEntry = (id: string, reason: string) => post(`/cashbook/entries/${id}/reverse`, { reason }, true)

export const listCashAccounts = (params: Record<string, unknown> = {}) => get<FinanceList>("/cash-accounts", params)
export const getCashAccount = (id: string) => get<FinanceRecord>(`/cash-accounts/${id}`)
export const createCashAccount = (input: FinanceRecord) => post("/cash-accounts", input)
export const updateCashAccount = async (id: string, input: FinanceRecord) => (await gatewayClient.patch<FinanceRecord>(`${FINANCE}/cash-accounts/${id}`, input)).data
export const listFinancialAccounts = () => get<FinanceList>("/accounts")
export const createFinancialAccount = (input: FinanceRecord) => post("/accounts", input)
export const listJournals = (params: Record<string, unknown> = {}) => get<FinanceList>("/journals", params)
export const getJournal = (id: string) => get<FinanceRecord>(`/journals/${id}`)
export const postJournal = (input: FinanceRecord) => post("/journals", input, true)
export const reverseJournal = (id: string, reason: string) => post(`/journals/${id}/reverse`, { reason }, true)

export const listPayables = (params: Record<string, unknown> = {}) => get<FinanceList>("/payables", params)
export const createReceivable = (input: FinanceRecord) => post("/receivables", input, true)
export const getReceivable = (id: string) => get<FinanceRecord>(`/receivables/${id}`)
export const payReceivable = (id: string, input: FinanceRecord) => post(`/receivables/${id}/payments`, input, true)
export const getPayable = (id: string) => get<FinanceRecord>(`/payables/${id}`)
export const getSupplierDebt = (id: string) => get<FinanceRecord>(`/suppliers/${id}/debt`)
export const recognizePayable = (input: FinanceRecord) => post("/payables", input, true)
export const paySupplierPayable = (id: string, input: FinanceRecord) => post(`/payables/${id}/payments`, input, true)
export const applySupplierReturnCredit = (id: string, input: FinanceRecord) => post(`/payables/${id}/return-credits`, input, true)

export const listRefunds = (params: Record<string, unknown> = {}) => get<FinanceList>("/refunds", params)
export const getRefund = (id: string) => get<FinanceRecord>(`/refunds/${id}`)
export const createRefund = (input: FinanceRecord) => post("/refunds", input, true)
export const approveRefund = (id: string) => post(`/refunds/${id}/approve`)
export const executeRefund = (id: string, input: FinanceRecord) => post(`/refunds/${id}/execute`, input, true)
export const confirmRefundOutcome = (id: string, input: FinanceRecord) => post(`/refunds/${id}/confirm-outcome`, input, true)

export const listSettlements = (params: Record<string, unknown> = {}) => get<FinanceList>("/settlements", params)
export const getSettlement = (id: string) => get<FinanceRecord>(`/settlements/${id}`)
export const confirmSettlement = (input: FinanceRecord) => post("/settlements/confirm", input, true)
export const processSettlementProviderCallback = (input: FinanceRecord) => post("/settlements/webhooks/provider-callback", input, true)
export const listCodReceivables = (params: Record<string, unknown> = {}) => get<FinanceList>("/cod/receivables", params)
export const createCodReceivable = (input: FinanceRecord) => post("/cod/receivables", input, true)
export const listCodBatches = (params: Record<string, unknown> = {}) => get<FinanceList>("/cod/settlement-batches", params)
export const getCodBatch = (id: string) => get<FinanceRecord>(`/cod/settlement-batches/${id}`)
export const importCodBatch = (input: FinanceRecord) => post("/cod/settlement-batches", input, true)
export const reconcileCodBatch = (id: string, input: FinanceRecord) => post(`/cod/settlement-batches/${id}/reconcile`, input, true)

export const reconcileShiftCash = (input: FinanceRecord) => post("/shifts/reconcile", input)
export const listShiftReconciliations = (branchId?: string) => get<FinanceList>("/shifts/reconciliations", branchId ? { branchId } : undefined)
export const listFinancialAdjustments = () => get<FinanceList>("/adjustments")
export const createFinancialAdjustment = (input: FinanceRecord) => post("/adjustments", input, true)
export const approveFinancialAdjustment = (id: string) => post(`/adjustments/${id}/approve`)
export const triggerFinanceReconciliation = (input: FinanceRecord) => post("/settlements/reconciliation-runs", input)
export const getFinanceReconciliationRun = (id: string) => get<FinanceRecord>(`/settlements/reconciliation-runs/${id}`)
export const listFinanceReconciliationIssues = (params: Record<string, unknown> = {}) => get<FinanceList>("/reconciliation-issues", params)
export const resolveFinanceReconciliationIssue = (id: string, input: FinanceRecord) => post(`/reconciliation-issues/${id}/resolve`, input)
export const getFinanceSummary = () => get<FinanceRecord>("/summary")
