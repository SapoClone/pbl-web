import { useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { RefreshCw, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { storeDay } from "@/lib/storeDay"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import * as finance from "@/api/finance/operations"

type Tab = "cashbook" | "accounts" | "payables" | "refunds" | "settlements" | "cod" | "reconciliation"
type Action = { id: string; label: string; input?: boolean; target?: boolean }
const tabs: Array<{ id: Tab; label: string }> = [
  { id: "cashbook", label: "Sổ quỹ" }, { id: "accounts", label: "Tài khoản & bút toán" },
  { id: "payables", label: "Công nợ NCC" }, { id: "refunds", label: "Hoàn tiền" },
  { id: "settlements", label: "Đối soát thanh toán" }, { id: "cod", label: "COD" },
  { id: "reconciliation", label: "Đối soát & điều chỉnh" }
]
const actions: Record<Tab, Action[]> = {
  cashbook: [
    { id: "receipt", label: "Tạo phiếu thu", input: true }, { id: "expense", label: "Tạo phiếu chi", input: true },
    { id: "category", label: "Tạo danh mục", input: true }, { id: "approve-entry", label: "Duyệt phiếu", target: true },
    { id: "post-entry", label: "Ghi sổ phiếu", target: true }, { id: "reverse-entry", label: "Đảo phiếu", target: true, input: true }
  ],
  accounts: [
    { id: "cash-account", label: "Tạo tài khoản tiền", input: true }, { id: "edit-cash-account", label: "Cập nhật tài khoản", target: true, input: true },
    { id: "financial-account", label: "Tạo tài khoản kế toán", input: true }, { id: "journal", label: "Ghi bút toán", input: true },
    { id: "reverse-journal", label: "Đảo bút toán", target: true, input: true }
  ],
  payables: [
    { id: "payable", label: "Ghi nhận công nợ NCC", input: true }, { id: "supplier-payment", label: "Thanh toán công nợ", target: true, input: true },
    { id: "supplier-credit", label: "Ghi nhận trả hàng/giảm trừ", target: true, input: true }
  ],
  refunds: [
    { id: "refund", label: "Tạo yêu cầu hoàn tiền", input: true }, { id: "approve-refund", label: "Duyệt hoàn tiền", target: true },
    { id: "execute-refund", label: "Thực hiện hoàn tiền", target: true, input: true }, { id: "refund-outcome", label: "Xác nhận kết quả", target: true, input: true }
  ],
  settlements: [{ id: "confirm-settlement", label: "Xác nhận thanh toán", input: true }, { id: "provider-callback", label: "Nhận kết quả cổng thanh toán", input: true }],
  cod: [
    { id: "cod-receivable", label: "Tạo khoản COD phải thu", input: true }, { id: "cod-batch", label: "Nhập bảng kê COD", input: true },
    { id: "cod-reconcile", label: "Đối soát bảng kê", target: true, input: true }
  ],
  reconciliation: [
    { id: "shift-reconcile", label: "Đối soát ca", input: true }, { id: "adjustment", label: "Tạo điều chỉnh", input: true },
    { id: "approve-adjustment", label: "Duyệt điều chỉnh", target: true }, { id: "reconciliation-run", label: "Chạy đối soát", input: true },
    { id: "resolve-issue", label: "Xử lý chênh lệch", target: true, input: true }
  ]
}

actions.accounts.push({ id: "cash-account-details", label: "Xem tài khoản tiền", target: true }, { id: "journal-details", label: "Xem bút toán", target: true })
actions.payables.push({ id: "receivable", label: "Tạo công nợ khách hàng", input: true }, { id: "receivable-details", label: "Xem công nợ khách hàng", target: true }, { id: "receivable-payment", label: "Thanh toán công nợ khách", target: true, input: true }, { id: "payable-details", label: "Xem công nợ NCC", target: true }, { id: "supplier-debt", label: "Xem tổng công nợ NCC", target: true })
actions.refunds.push({ id: "refund-details", label: "Xem yêu cầu hoàn tiền", target: true })
actions.settlements.push({ id: "settlement-details", label: "Xem settlement", target: true })
actions.cod.push({ id: "cod-batch-details", label: "Xem bảng kê COD", target: true })
actions.reconciliation.push({ id: "reconciliation-run-details", label: "Xem kết quả đối soát", target: true })

const asRecords = (value: unknown): finance.FinanceRecord[] => {
  if (Array.isArray(value)) return value as finance.FinanceRecord[]
  if (value && typeof value === "object") {
    const v = value as { data?: unknown; items?: unknown }
    if (Array.isArray(v.data)) return v.data as finance.FinanceRecord[]
    if (Array.isArray(v.items)) return v.items as finance.FinanceRecord[]
  }
  return value && typeof value === "object" ? [value as finance.FinanceRecord] : []
}
const pretty = (value: unknown) => JSON.stringify(value, null, 2)
const pickId = (row: finance.FinanceRecord) => String(row.id ?? row.code ?? "")

async function loadTab(tab: Tab) {
  const safe = async (fn: () => Promise<unknown>) => {
    try { return await fn() } catch (error) { return { error: error instanceof Error ? error.message : "Không tải được dữ liệu" } }
  }
  if (tab === "cashbook") return Promise.all([
    safe(() => finance.listCashbookEntries({ limit: 50, offset: 0 })), safe(() => finance.listCashbookCategories()), safe(() => finance.listCashAccounts())
  ]).then(([entries, categories, accounts]) => ({ entries, categories, accounts }))
  if (tab === "accounts") return Promise.all([
    safe(() => finance.listCashAccounts()), safe(() => finance.listFinancialAccounts()), safe(() => finance.listJournals({ limit: 50, offset: 0 }))
  ]).then(([cashAccounts, accounts, journals]) => ({ cashAccounts, accounts, journals }))
  if (tab === "payables") return safe(() => finance.listPayables({ limit: 50, offset: 0 }))
  if (tab === "refunds") return safe(() => finance.listRefunds({ limit: 50, offset: 0 }))
  if (tab === "settlements") return safe(() => finance.listSettlements({ limit: 50, offset: 0 }))
  if (tab === "cod") return Promise.all([
    safe(() => finance.listCodReceivables({ limit: 50, offset: 0 })), safe(() => finance.listCodBatches({ limit: 50, offset: 0 }))
  ]).then(([receivables, batches]) => ({ receivables, batches }))
  return Promise.all([
    safe(() => finance.getFinanceSummary()), safe(() => finance.listShiftReconciliations()),
    safe(() => finance.listFinancialAdjustments()), safe(() => finance.listFinanceReconciliationIssues({ limit: 50, offset: 0 }))
  ]).then(([summary, shifts, adjustments, issues]) => ({ summary, shifts, adjustments, issues }))
}

async function runAction(action: string, id: string, payload: finance.FinanceRecord) {
  switch (action) {
    case "receipt": return finance.createCashbookReceipt(payload)
    case "expense": return finance.createCashbookExpense(payload)
    case "category": return finance.createCashbookCategory(payload as never)
    case "approve-entry": return finance.approveCashbookEntry(id)
    case "post-entry": return finance.postCashbookEntry(id)
    case "reverse-entry": return finance.reverseCashbookEntry(id, String(payload.reason ?? ""))
    case "cash-account": return finance.createCashAccount(payload)
    case "edit-cash-account": return finance.updateCashAccount(id, payload)
    case "financial-account": return finance.createFinancialAccount(payload)
    case "journal": return finance.postJournal(payload)
    case "reverse-journal": return finance.reverseJournal(id, String(payload.reason ?? ""))
    case "payable": return finance.recognizePayable(payload)
    case "supplier-payment": return finance.paySupplierPayable(id, payload)
    case "receivable": return finance.createReceivable(payload)
    case "receivable-details": return finance.getReceivable(id)
    case "receivable-payment": return finance.payReceivable(id, payload)
    case "payable-details": return finance.getPayable(id)
    case "supplier-debt": return finance.getSupplierDebt(id)
    case "cash-account-details": return finance.getCashAccount(id)
    case "journal-details": return finance.getJournal(id)
    case "supplier-credit": return finance.applySupplierReturnCredit(id, payload)
    case "refund": return finance.createRefund(payload)
    case "refund-details": return finance.getRefund(id)
    case "approve-refund": return finance.approveRefund(id)
    case "execute-refund": return finance.executeRefund(id, payload)
    case "refund-outcome": return finance.confirmRefundOutcome(id, payload)
    case "confirm-settlement": return finance.confirmSettlement(payload)
    case "settlement-details": return finance.getSettlement(id)
    case "provider-callback": return finance.processSettlementProviderCallback(payload)
    case "cod-receivable": return finance.createCodReceivable(payload)
    case "cod-batch": return finance.importCodBatch(payload)
    case "cod-batch-details": return finance.getCodBatch(id)
    case "cod-reconcile": return finance.reconcileCodBatch(id, payload)
    case "shift-reconcile": return finance.reconcileShiftCash(payload)
    case "adjustment": return finance.createFinancialAdjustment(payload)
    case "approve-adjustment": return finance.approveFinancialAdjustment(id)
    case "reconciliation-run": return finance.triggerFinanceReconciliation(payload)
    case "reconciliation-run-details": return finance.getFinanceReconciliationRun(id)
    case "resolve-issue": return finance.resolveFinanceReconciliationIssue(id, payload)
    default: throw new Error("Chức năng chưa được hỗ trợ")
  }
}

const sectionTitles: Record<string, string> = {
  entries: "Phiếu thu, chi", categories: "Danh mục thu, chi", cashAccounts: "Quỹ tiền", accounts: "Tài khoản kế toán",
  journals: "Bút toán", receivables: "COD phải thu", batches: "Bảng kê COD", summary: "Tổng hợp",
  shifts: "Đối soát ca", adjustments: "Điều chỉnh", issues: "Chênh lệch cần xử lý"
}
const statusLabels: Record<string, string> = {
  POSTED: "Đã ghi sổ", DRAFT: "Nháp", APPROVED: "Đã duyệt", REVERSED: "Đã đảo", CANCELLED: "Đã hủy", ACTIVE: "Đang dùng",
  INACTIVE: "Ngừng dùng", OPEN: "Còn nợ", PARTIALLY_PAID: "Trả một phần", PAID: "Đã trả", SETTLED: "Đã nhận tiền",
  PENDING: "Đang chờ", COMPLETED: "Hoàn tất", FAILED: "Thất bại", RECONCILED: "Đã đối soát", IMPORTED: "Đã nhập", RESOLVED: "Đã xử lý"
}
const AMOUNT_FIELDS = ["amount", "currentBalance", "outstandingAmount", "settledAmount", "totalDebit", "expectedNetAmount", "totalNetPayout"]

const rowAmount = (row: finance.FinanceRecord) => {
  const field = AMOUNT_FIELDS.find((name) => row[name] != null)
  if (!field) return ""
  const sign = field !== "amount" ? "" : row.direction === "EXPENSE" ? "-" : row.direction === "RECEIPT" ? "+" : ""
  return `${sign}${Number(row[field]).toLocaleString("vi-VN")} ₫`
}
const rowNote = (row: finance.FinanceRecord) => {
  const date = row.effectiveDate ?? row.createdAt
  return [
    row.code ? row.name : null,
    row.direction === "RECEIPT" ? "Phiếu thu" : row.direction === "EXPENSE" ? "Phiếu chi" : null,
    date ? storeDay(new Date(String(date))).split("-").reverse().join("/") : null
  ].filter(Boolean).map(String)
}

function DataSection({ title, value }: { title: string; value: unknown }) {
  const rows = asRecords(value)
  if (value && typeof value === "object" && "error" in value) return <section className="rounded-xl border border-rose-200 bg-rose-50 p-4"><h3 className="font-semibold text-rose-800">{title}</h3><p className="mt-1 text-sm text-rose-700">{String((value as { error: unknown }).error)}</p></section>
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-semibold text-slate-800">{title}</h3><span className="text-xs text-slate-500">{rows.length} mục</span></div>
    {rows.length ? <div className="divide-y divide-slate-100">
      {rows.slice(0, 12).map((row, index) => {
        const status = String(row.status ?? row.settlementStatus ?? "")
        const amount = rowAmount(row)
        return <details key={pickId(row) || index} className="group px-4 py-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm">
            <span className="min-w-0"><span className="block truncate font-medium text-slate-700">{String(row.code ?? row.name ?? row.title ?? row.id ?? `Bản ghi ${index + 1}`)}</span><span className="block truncate text-xs text-slate-500">{rowNote(row).join(" · ")}</span></span>
            <span className="flex shrink-0 items-center gap-3">{amount && <span className={`font-semibold tabular-nums ${amount.startsWith("-") ? "text-rose-700" : "text-slate-800"}`}>{amount}</span>}{status && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{statusLabels[status] ?? status}</span>}</span>
          </summary>
          <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">{pretty(row)}</pre>
        </details>
      })}
    </div> : <div className="p-5 text-sm text-slate-500">Chưa có dữ liệu.</div>}
  </section>
}

export function FinancePage() {
  const isDemo = Boolean(useStoreAuth((state) => state.tokens?.isDemo))
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>("cashbook")
  const [action, setAction] = useState("")
  const [targetId, setTargetId] = useState("")
  const [payloadText, setPayloadText] = useState("{}")
  const [result, setResult] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const query = useQuery({ queryKey: ["finance-workspace", tab], queryFn: () => loadTab(tab), enabled: !isDemo })
  const sections = useMemo(() => {
    const data = query.data
    if (!data || typeof data !== "object") return []
    // a tab of one list answers with its rows and paging, or with an error
    if (Array.isArray(data) || "data" in data || "error" in data) return [[tabs.find((item) => item.id === tab)!.label, data] as const]
    return Object.entries(data as Record<string, unknown>).map(([key, value]) => [tab === "cashbook" && key === "accounts" ? "Quỹ tiền" : sectionTitles[key] ?? key, value] as const)
  }, [query.data, tab])
  const chosenAction = actions[tab].find((item) => item.id === action)
  const execute = async () => {
    setError(""); setResult(""); setBusy(true)
    try {
      const payload = JSON.parse(payloadText || "{}") as finance.FinanceRecord
      const response = await runAction(action, targetId, payload)
      setResult(pretty(response))
      await queryClient.invalidateQueries({ queryKey: ["finance-workspace", tab] })
    } catch (e) { setError(e instanceof Error ? e.message : "Không thực hiện được thao tác") }
    finally { setBusy(false) }
  }
  const downloadExport = async () => {
    try {
      const blob = await finance.exportCashbookEntries({ limit: 500 })
      const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "so-quy.csv"; a.click(); URL.revokeObjectURL(url)
    } catch (e) { setError(e instanceof Error ? e.message : "Không xuất được sổ quỹ") }
  }

  return <div className="mx-auto max-w-[1520px] space-y-5 py-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#16866f]">Quản trị tài chính</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Tài chính & đối soát</h1><p className="mt-1 text-sm text-slate-500">Phiếu thu chi, công nợ, hoàn tiền, COD và các phiên đối soát.</p></div><Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}><RefreshCw size={15} className="mr-2" />Làm mới</Button></header>
    <div className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2">{tabs.map((item) => <button key={item.id} type="button" onClick={() => { setTab(item.id); setAction(""); setError(""); setResult("") }} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold ${tab === item.id ? "bg-[#16866f] text-white" : "text-slate-600 hover:bg-slate-100"}`}>{item.label}</button>)}</div>
    {isDemo ? <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Các nghiệp vụ tài chính chỉ khả dụng với tài khoản thật.</div> : <>
      <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <summary className="flex cursor-pointer items-center gap-2"><Wallet size={17} className="text-[#16866f]" /><h2 className="font-semibold text-slate-800">Thao tác nâng cao: {tabs.find((item) => item.id === tab)?.label}</h2></summary>
        <div className="mt-3 grid gap-3 md:grid-cols-[minmax(200px,1fr)_minmax(180px,0.8fr)]">
          <label className="text-xs font-semibold text-slate-600">Nghiệp vụ<select value={action} onChange={(e) => setAction(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"><option value="">Chọn nghiệp vụ…</option>{actions[tab].map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          {chosenAction?.target && <label className="text-xs font-semibold text-slate-600">Mã bản ghi / ID<input value={targetId} onChange={(e) => setTargetId(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" placeholder="UUID của bản ghi" /></label>}
        </div>
        {chosenAction?.input && <label className="mt-3 block text-xs font-semibold text-slate-600">Dữ liệu gửi lên API (JSON)<textarea value={payloadText} onChange={(e) => setPayloadText(e.target.value)} rows={5} spellCheck={false} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-700" placeholder="Nhập các trường theo yêu cầu của nghiệp vụ" /></label>}
        {chosenAction && <div className="mt-3 flex items-center gap-3"><Button onClick={execute} disabled={busy || (chosenAction.target && !targetId)}>{busy ? "Đang gửi…" : chosenAction.label}</Button><span className="text-xs text-slate-500">API kiểm tra quyền và dữ liệu trước khi ghi.</span></div>}
        {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {result && <pre className="mt-3 max-h-56 overflow-auto rounded-lg bg-emerald-50 p-3 text-xs text-emerald-900">{result}</pre>}
      </details>
      {tab === "cashbook" && <div className="flex justify-end"><Button variant="outline" onClick={downloadExport}>Xuất sổ quỹ CSV</Button></div>}
      {query.isLoading ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Đang tải dữ liệu…</div> : query.isError ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">Không tải được dữ liệu tài chính. Kiểm tra quyền finance.view và kết nối API.</div> : <div className="grid gap-4 lg:grid-cols-2">{sections.map(([key, value]) => <DataSection key={key} title={key} value={value} />)}</div>}
    </>}
  </div>
}
