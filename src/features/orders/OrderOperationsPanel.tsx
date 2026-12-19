import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import * as sales from "@/api/sales/operations"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

type Row = Record<string, unknown> & { id?: string; code?: string; status?: string }
const rowsOf = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : (value as { data?: Row[] } | undefined)?.data ?? []
const json = (value: unknown) => JSON.stringify(value, null, 2)

export function OrderOperationsPanel() {
  const isDemo = Boolean(useStoreAuth((s) => s.tokens?.isDemo))
  const client = useQueryClient()
  const [orderId, setOrderId] = useState("")
  const [recordId, setRecordId] = useState("")
  const [action, setAction] = useState("create-return")
  const [payload, setPayload] = useState("{}")
  const [result, setResult] = useState("")
  const [error, setError] = useState("")
  const returns = useQuery({ queryKey: ["sales-returns"], queryFn: () => sales.listSalesReturns({ limit: 50, offset: 0 }), enabled: !isDemo })
  const fulfillments = useQuery({ queryKey: ["order-fulfillments", orderId], queryFn: () => sales.listOrderFulfillments(orderId), enabled: !isDemo && Boolean(orderId) && action === "list-fulfillments" })
  const mutation = useMutation({ mutationFn: async () => {
    const body = JSON.parse(payload || "{}") as sales.SalesRecord
    switch (action) {
      case "create-return": return sales.createSalesReturn(body)
      case "return-details": return sales.getSalesReturn(recordId)
      case "return-approve": return sales.approveSalesReturn(recordId)
      case "return-reject": return sales.rejectSalesReturn(recordId, String(body.reason ?? ""))
      case "return-receive": return sales.receiveSalesReturn(recordId, body)
      case "return-refund": return sales.requestSalesReturnRefund(recordId, body)
      case "fulfillment-create": return sales.createOrderFulfillment(orderId, body)
      case "fulfillment-confirm": return sales.confirmFulfillment(recordId, body)
      default: return sales.listOrderFulfillments(orderId)
    }
  }, onSuccess: async (data) => { setResult(json(data)); setError(""); await Promise.all([client.invalidateQueries({ queryKey: ["sales-returns"] }), client.invalidateQueries({ queryKey: ["order-fulfillments"] })]) }, onError: (e) => { setError(e.message); setResult("") } })
  if (isDemo) return null
  const needsOrder = action === "fulfillment-create" || action === "list-fulfillments"
  const needsRecord = ["return-details", "return-approve", "return-reject", "return-receive", "return-refund", "fulfillment-confirm"].includes(action)
  const needsBody = !["return-details", "return-approve", "list-fulfillments"].includes(action)
  const items = rowsOf(returns.data)
  return <details className="mt-5 rounded-2xl border border-slate-200 bg-white">
    <summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-slate-800">Quản lý trả hàng và fulfillment</summary>
    <div className="space-y-4 border-t border-slate-100 p-5">
      <section className="overflow-hidden rounded-xl border border-slate-200"><header className="border-b border-slate-100 px-4 py-3 text-sm font-semibold">Yêu cầu trả hàng ({items.length})</header>{returns.isLoading ? <p className="p-4 text-sm text-slate-500">Đang tải…</p> : returns.isError ? <p className="p-4 text-sm text-rose-600">{returns.error.message}</p> : <div className="max-h-64 divide-y divide-slate-100 overflow-auto">{items.map((row, i) => <button key={String(row.id ?? i)} type="button" onClick={() => { setAction("return-details"); setRecordId(String(row.id ?? "")) }} className="flex w-full justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50"><span className="font-medium">{String(row.code ?? row.id ?? `Yêu cầu ${i + 1}`)}</span><span className="text-xs text-slate-500">{String(row.status ?? "")}</span></button>)}{!items.length && <p className="p-4 text-sm text-slate-500">Chưa có yêu cầu trả hàng.</p>}</div>}</section>
      <div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Nghiệp vụ<select value={action} onChange={(e) => setAction(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"><option value="create-return">Tạo yêu cầu trả hàng</option><option value="return-details">Xem yêu cầu trả hàng</option><option value="return-approve">Duyệt trả hàng</option><option value="return-reject">Từ chối trả hàng</option><option value="return-receive">Nhận hàng trả</option><option value="return-refund">Tạo yêu cầu hoàn tiền</option><option value="list-fulfillments">Xem fulfillment theo đơn</option><option value="fulfillment-create">Tạo fulfillment</option><option value="fulfillment-confirm">Xác nhận fulfillment</option></select></label>{needsOrder && <label className="text-xs font-semibold text-slate-600">Order ID<input value={orderId} onChange={(e) => setOrderId(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" placeholder="UUID của đơn hàng" /></label>}{needsRecord && <label className="text-xs font-semibold text-slate-600">Return / fulfillment ID<input value={recordId} onChange={(e) => setRecordId(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" placeholder="UUID bản ghi" /></label>}</div>
      {needsBody && <label className="block text-xs font-semibold text-slate-600">Payload JSON<textarea rows={5} value={payload} onChange={(e) => setPayload(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs" /></label>}
      <Button disabled={mutation.isPending || (needsOrder && !orderId) || (needsRecord && !recordId)} onClick={() => mutation.mutate()}>{mutation.isPending ? "Đang gửi…" : "Thực hiện"}</Button>
      {fulfillments.data && <pre className="max-h-48 overflow-auto rounded-lg bg-slate-50 p-3 text-xs">{json(fulfillments.data)}</pre>}{error && <p role="alert" className="text-sm text-rose-600">{error}</p>}{result && <pre className="max-h-64 overflow-auto rounded-lg bg-emerald-50 p-3 text-xs">{result}</pre>}
    </div>
  </details>
}
