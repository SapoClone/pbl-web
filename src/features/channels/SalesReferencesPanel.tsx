import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { listBranches } from "@/api/platform/branches"
import { createRegister, createSalesChannel, listRegisters, listSalesChannels, updateRegister, updateSalesChannel } from "@/api/sales/operations"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

type ReferenceRow = Record<string, unknown> & { id: string; name?: string; type?: string; code?: string; status?: string }
const getRows = (data: unknown): ReferenceRow[] => Array.isArray(data) ? data as ReferenceRow[] : (data as { data?: ReferenceRow[] } | undefined)?.data ?? []
const input = "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#16866f]"

export function SalesReferencesPanel() {
  const isDemo = Boolean(useStoreAuth((s) => s.tokens?.isDemo))
  const client = useQueryClient()
  const [branchId, setBranchId] = useState("")
  const [channelType, setChannelType] = useState("")
  const [channelName, setChannelName] = useState("")
  const [registerCode, setRegisterCode] = useState("")
  const [registerName, setRegisterName] = useState("")
  const [error, setError] = useState("")
  const branches = useQuery({ queryKey: ["branches"], queryFn: listBranches, enabled: !isDemo })
  const channels = useQuery({ queryKey: ["sales-channels"], queryFn: listSalesChannels, enabled: !isDemo })
  const registers = useQuery({ queryKey: ["sales-registers", branchId], queryFn: () => listRegisters({ branchId }), enabled: !isDemo && Boolean(branchId) })
  const createChannel = useMutation({ mutationFn: () => createSalesChannel({ type: channelType, name: channelName }), onSuccess: () => { setChannelType(""); setChannelName(""); client.invalidateQueries({ queryKey: ["sales-channels"] }) }, onError: (e) => setError(e.message) })
  const createReg = useMutation({ mutationFn: () => createRegister({ branchId, code: registerCode, name: registerName }), onSuccess: () => { setRegisterCode(""); setRegisterName(""); client.invalidateQueries({ queryKey: ["sales-registers"] }) }, onError: (e) => setError(e.message) })
  const channelRows = getRows(channels.data)
  const registerRows = getRows(registers.data)
  const branchRows = branches.data?.data ?? []
  const setChannelStatus = async (row: ReferenceRow) => { setError(""); try { await updateSalesChannel(row.id, { status: row.status === "disabled" ? "active" : "disabled" }); await client.invalidateQueries({ queryKey: ["sales-channels"] }) } catch (e) { setError(e instanceof Error ? e.message : "Không cập nhật được kênh") } }
  const setRegisterStatus = async (row: ReferenceRow) => { setError(""); try { await updateRegister(row.id, { status: row.status === "inactive" ? "active" : "inactive" }); await client.invalidateQueries({ queryKey: ["sales-registers"] }) } catch (e) { setError(e instanceof Error ? e.message : "Không cập nhật được quầy") } }
  if (isDemo) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">Quản lý kênh bán và quầy POS cần tài khoản thật.</div>
  return <div className="space-y-5">
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <header className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-800">Kênh bán hàng</h2><p className="mt-1 text-xs text-slate-500">Các kênh thủ công và kênh cửa hàng dùng trong đơn bán.</p></header>
        <form className="grid gap-2 border-b border-slate-100 p-4 sm:grid-cols-[1fr_1.4fr_auto]" onSubmit={(e) => { e.preventDefault(); createChannel.mutate() }}><input required pattern="[a-z][a-z0-9_]{1,23}" title="Dạng chữ thường, số hoặc gạch dưới" className={input} value={channelType} onChange={(e) => setChannelType(e.target.value)} placeholder="type: instagram" /><input required className={input} value={channelName} onChange={(e) => setChannelName(e.target.value)} placeholder="Tên kênh" /><Button disabled={createChannel.isPending}>Thêm</Button></form>
        {channels.isLoading ? <p className="p-5 text-sm text-slate-500">Đang tải…</p> : <div className="divide-y divide-slate-100">{channelRows.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3"><div><p className="text-sm font-medium text-slate-800">{row.name}</p><p className="text-xs text-slate-500">{row.type} · {row.status}</p></div><Button size="sm" variant="outline" onClick={() => void setChannelStatus(row)}>{row.status === "disabled" ? "Kích hoạt" : "Tắt kênh"}</Button></div>)}{!channelRows.length && <p className="p-5 text-sm text-slate-500">Chưa có kênh bán.</p>}</div>}
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <header className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-800">Quầy POS</h2><p className="mt-1 text-xs text-slate-500">Chọn chi nhánh để quản lý quầy thu ngân.</p></header>
        <div className="border-b border-slate-100 p-4"><select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={`${input} w-full`}><option value="">Chọn chi nhánh…</option>{branchRows.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div>
        {branchId && <form className="grid gap-2 border-b border-slate-100 p-4 sm:grid-cols-[.7fr_1.2fr_auto]" onSubmit={(e) => { e.preventDefault(); createReg.mutate() }}><input required className={input} value={registerCode} onChange={(e) => setRegisterCode(e.target.value)} placeholder="Mã quầy" /><input required className={input} value={registerName} onChange={(e) => setRegisterName(e.target.value)} placeholder="Tên quầy" /><Button disabled={createReg.isPending}>Thêm</Button></form>}
        {!branchId ? <p className="p-5 text-sm text-slate-500">Chọn chi nhánh để xem quầy.</p> : registers.isLoading ? <p className="p-5 text-sm text-slate-500">Đang tải…</p> : <div className="divide-y divide-slate-100">{registerRows.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3"><div><p className="text-sm font-medium text-slate-800">{row.name}</p><p className="text-xs text-slate-500">{row.code} · {row.status}</p></div><Button size="sm" variant="outline" onClick={() => void setRegisterStatus(row)}>{row.status === "inactive" ? "Kích hoạt" : "Tắt quầy"}</Button></div>)}{!registerRows.length && <p className="p-5 text-sm text-slate-500">Chi nhánh chưa có quầy POS.</p>}</div>}
      </section>
    </div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  </div>
}
