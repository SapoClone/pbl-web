import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import * as sales from "@/api/sales/operations"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { PosSelect } from "./PosDropdown"

type Operation = { id: string; label: string; target?: boolean; body?: boolean }
const operations: Operation[] = [
  { id: "quote", label: "Tính báo giá", body: true }, { id: "draft-create", label: "Tạo đơn nháp", body: true },
  { id: "draft-update", label: "Cập nhật đơn nháp", target: true, body: true }, { id: "draft-delete", label: "Xóa đơn nháp", target: true },
  { id: "checkout-get", label: "Tra cứu checkout", target: true }, { id: "checkout-reconcile", label: "Đối soát checkout", body: true },
  { id: "checkout-retry", label: "Thử lại checkout", target: true }, { id: "checkout-payment", label: "Xác nhận thanh toán", target: true, body: true }, { id: "checkout-cancel", label: "Hủy checkout", target: true, body: true },
  { id: "shift-get", label: "Tra cứu ca", target: true }, { id: "shift-update", label: "Cập nhật ca", target: true, body: true },
  { id: "shift-count", label: "Nhập kiểm quỹ", target: true, body: true }, { id: "shift-approve", label: "Duyệt đóng ca", target: true, body: true },
  { id: "shift-reject", label: "Từ chối đóng ca", target: true, body: true }, { id: "shift-cash", label: "Ghi thu/chi trong ca", target: true, body: true },
  { id: "cash-settings", label: "Xem cài đặt tiền mặt" }, { id: "cash-settings-update", label: "Cập nhật cài đặt tiền mặt", body: true }
]
const showData = (data: unknown) => JSON.stringify(data, null, 2)

async function invoke(id: string, target: string, body: Record<string, unknown>) {
  switch (id) {
    case "quote": return sales.quotePosOrder(body)
    case "draft-create": return sales.createPosDraft(body)
    case "draft-update": return sales.updatePosDraft(target, body)
    case "draft-delete": return sales.deletePosDraft(target)
    case "checkout-get": return sales.getPosCheckout(target)
    case "checkout-reconcile": return sales.reconcilePosCheckouts(body)
    case "checkout-retry": return sales.retryPosCheckout(target)
    case "checkout-payment": return sales.confirmPosCheckoutPayment(target, body)
    case "checkout-cancel": return sales.cancelPosCheckout(target, body)
    case "shift-get": return sales.getPosShift(target)
    case "shift-update": return sales.updatePosShift(target, body)
    case "shift-count": return sales.countPosShift(target, body)
    case "shift-approve": return sales.approvePosShiftClose(target, body)
    case "shift-reject": return sales.rejectPosShiftClose(target, String(body.reason ?? ""))
    case "shift-cash": return sales.addPosShiftCashEntry(target, body)
    case "cash-settings": return sales.getCashSettings()
    case "cash-settings-update": return sales.updateCashSettings(body)
    default: throw new Error("Chọn thao tác trước")
  }
}

export function PosOperationsPanel() {
  const isDemo = Boolean(useStoreAuth((s) => s.tokens?.isDemo))
  const client = useQueryClient()
  const [operation, setOperation] = useState("")
  const [target, setTarget] = useState("")
  const [body, setBody] = useState("{}")
  const [result, setResult] = useState("")
  const [error, setError] = useState("")
  const drafts = useQuery({ queryKey: ["pos-drafts"], queryFn: () => sales.listPosDrafts({ limit: 20 }), enabled: !isDemo })
  const shifts = useQuery({ queryKey: ["pos-shifts"], queryFn: () => sales.listPosShifts({ limit: 20 }), enabled: !isDemo })
  const shortage = useQuery({ queryKey: ["pos-cash-shortages"], queryFn: () => sales.listCashShortages({ limit: 20 }), enabled: !isDemo })
  const mutation = useMutation({ mutationFn: () => invoke(operation, target, JSON.parse(body || "{}") as Record<string, unknown>), onSuccess: async (data) => { setResult(showData(data)); setError(""); await Promise.all([client.invalidateQueries({ queryKey: ["pos-drafts"] }), client.invalidateQueries({ queryKey: ["pos-shifts"] }), client.invalidateQueries({ queryKey: ["pos-cash-shortages"] })]) }, onError: (e) => { setError(e.message); setResult("") } })
  const operationMeta = operations.find((item) => item.id === operation)
  const recordList = (value: unknown) => Array.isArray(value) ? value : (value as { data?: unknown[] } | undefined)?.data ?? []
  return <details className="mt-8 rounded-2xl border border-slate-200 bg-white">
    <summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-slate-800">Quản lý đơn nháp, checkout và ca thu ngân</summary>
    {isDemo ? <p className="px-5 pb-5 text-sm text-amber-700">Chức năng này chỉ có ở tài khoản thật.</p> : <div className="space-y-4 border-t border-slate-100 p-5">
      <div className="grid gap-4 lg:grid-cols-3">{[["Đơn nháp", drafts.data], ["Ca bán hàng", shifts.data], ["Chênh lệch tiền mặt", shortage.data]].map(([label, value]) => <section key={String(label)} className="rounded-xl border border-slate-200 p-3"><h3 className="mb-2 text-xs font-semibold text-slate-700">{String(label)}</h3><pre className="max-h-48 overflow-auto whitespace-pre-wrap text-[11px] leading-4 text-slate-500">{JSON.stringify(recordList(value), null, 2)}</pre></section>)}</div>
      <div className="grid gap-3 md:grid-cols-[1fr_1fr]"><div className="text-xs font-semibold text-slate-600">Thao tác<PosSelect label="Thao tác" value={operation} onChange={setOperation} className="mt-1" buttonClassName="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 focus:border-[#16866f]" options={[{ value: "", label: "Chọn API…" }, ...operations.map((op) => ({ value: op.id, label: op.label }))]} /></div>{operationMeta?.target && <label className="text-xs font-semibold text-slate-600">ID đơn nháp / checkout / ca<input value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" /></label>}</div>
      {operationMeta?.body && <label className="block text-xs font-semibold text-slate-600">Payload JSON<textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs" /></label>}
      {operation && <Button disabled={mutation.isPending || (operationMeta?.target && !target)} onClick={() => mutation.mutate()}>{mutation.isPending ? "Đang gửi…" : operationMeta?.label}</Button>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{result && <pre className="max-h-64 overflow-auto rounded-lg bg-emerald-50 p-3 text-xs">{result}</pre>}
    </div>}
  </details>
}
