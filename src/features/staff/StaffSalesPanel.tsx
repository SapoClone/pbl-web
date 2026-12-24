import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { listMembers } from "@/api/platform/members"
import { getStaffSalesProducts, listStaffSales } from "@/api/sales/operations"
import { storeDay } from "@/lib/storeDay"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

type Row = Record<string, unknown> & { staffId?: string; accountId?: string; id?: string; staffName?: string; name?: string }
const rowsOf = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : (value as { data?: Row[] } | undefined)?.data ?? []

export function StaffSalesPanel() {
  const isDemo = Boolean(useStoreAuth((s) => s.tokens?.isDemo))
  const [from, setFrom] = useState(() => storeDay())
  const [to, setTo] = useState(() => storeDay())
  const [period, setPeriod] = useState({ from: storeDay(), to: storeDay() })
  const [selected, setSelected] = useState("")
  const staffQuery = useQuery({ queryKey: ["staff-sales", period], queryFn: () => listStaffSales(period), enabled: !isDemo })
  const productsQuery = useQuery({ queryKey: ["staff-sales-products", selected, period], queryFn: () => getStaffSalesProducts(selected, period), enabled: !isDemo && Boolean(selected) })
  // sales answers with ids only: the names live in platform
  const membersQuery = useQuery({ queryKey: ["members"], queryFn: () => listMembers(), enabled: !isDemo })
  const nameById = new Map((membersQuery.data ?? []).map((m) => [m.accountId, m.name]))
  const staff = rowsOf(staffQuery.data)
  const products = rowsOf(productsQuery.data)
  if (isDemo) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">Báo cáo doanh số theo nhân viên cần tài khoản thật.</div>
  return <div className="space-y-4">
    <section className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"><label className="text-xs font-semibold text-slate-600">Từ ngày<input className="mt-1 block h-10 rounded-lg border border-slate-200 px-3 text-sm font-normal" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="text-xs font-semibold text-slate-600">Đến ngày<input className="mt-1 block h-10 rounded-lg border border-slate-200 px-3 text-sm font-normal" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label><button type="button" className="h-10 rounded-lg bg-[#16866f] px-4 text-sm font-semibold text-white" onClick={() => { setPeriod({ from, to }); setSelected("") }}>Áp dụng</button></section>
    {staffQuery.isError ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{staffQuery.error.message}</p> : <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><header className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-800">Doanh số theo nhân viên</h2></header>{staffQuery.isLoading ? <p className="p-5 text-sm text-slate-500">Đang tải…</p> : <div className="divide-y divide-slate-100">{staff.map((row, index) => { const id = String(row.staffId ?? row.accountId ?? row.id ?? ""); return <button key={id || index} type="button" onClick={() => setSelected(id)} className={`flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 ${selected === id ? "bg-emerald-50" : ""}`}><span><span className="block text-sm font-semibold text-slate-800">{nameById.get(id) ?? (membersQuery.isLoading ? "…" : `Nhân viên ${id.slice(0, 8)}`)}</span><span className="text-xs text-slate-500">{String(row.ordersCount ?? 0)} đơn · {String(row.itemsSold ?? 0)} sản phẩm</span></span><span className="text-sm font-bold text-[#147853]">{Number(row.revenue ?? row.totalRevenue ?? 0).toLocaleString("vi-VN")} ₫</span></button> })}{!staff.length && <p className="p-5 text-sm text-slate-500">Không có doanh số trong khoảng ngày này.</p>}</div>}</section>}
    {selected && <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><header className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-800">Sản phẩm đã bán</h2></header>{productsQuery.isLoading ? <p className="p-5 text-sm text-slate-500">Đang tải…</p> : productsQuery.isError ? <p className="p-5 text-sm text-rose-600">{productsQuery.error.message}</p> : <div className="divide-y divide-slate-100">{products.map((row, i) => <div key={String(row.skuId ?? row.id ?? i)} className="flex justify-between gap-3 px-5 py-3 text-sm"><span className="font-medium text-slate-700">{String(row.productName ?? row.name ?? row.skuCode ?? "Sản phẩm")}</span><span className="text-slate-500">SL {String(row.quantity ?? row.unitsSold ?? 0)} · {Number(row.revenue ?? row.totalRevenue ?? 0).toLocaleString("vi-VN")} ₫</span></div>)}</div>}</section>}
  </div>
}
