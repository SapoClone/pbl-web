/* eslint-disable react/jsx-key -- DataTable supplies cell keys. */
import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { adminQueryOptions } from "@/api/admin"
import { adminDateTime, adminLiveApi, connectionStatuses, syncStatuses, webhookStatuses } from "@/api/admin/adminLiveApi"
import { getApiErrorMessage } from "@/api/axios"
import { USE_MOCK_ADMIN } from "@/config/env-config"
import { Badge, Button, Card, DataTable, Heading, InfoGrid } from "./AdminUi"

export function Integrations() {
  const [tab, setTab] = useState<"connections" | "sync" | "webhooks">("connections")
  const [input, setInput] = useState("")
  const [search, setSearch] = useState("")
  const [channel, setChannel] = useState("")
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState("")
  const [connectionId, setConnectionId] = useState("")
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState("")
  const key = useRef(crypto.randomUUID())
  const client = useQueryClient()
  useEffect(() => { const timer = setTimeout(() => { setSearch(input.trim()); setPage(1) }, 350); return () => clearTimeout(timer) }, [input])
  const connections = useQuery({ ...adminQueryOptions.integrationsPage({ search, channel, status, page, pageSize: 6 }), enabled: tab === "connections" })
  const detail = useQuery(adminQueryOptions.integrationDetail(selectedId))
  const logs = useQuery({ queryKey: ["admin", "sync-history", connectionId, page], queryFn: () => adminLiveApi.syncHistory({ connectionId: connectionId || undefined, page, pageSize: 6 }), enabled: !USE_MOCK_ADMIN && tab === "sync" })
  const webhooks = useQuery({ queryKey: ["admin", "webhook-events", connectionId, page], queryFn: () => adminLiveApi.webhooks({ connectionId: connectionId || undefined, page, pageSize: 6 }), enabled: !USE_MOCK_ADMIN && tab === "webhooks" })
  const check = useMutation({ mutationFn: () => adminLiveApi.checkConnection(selectedId), onSuccess: (data) => setMessage(`${connectionStatuses[data.status] ?? data.status}: ${data.message} · ${adminDateTime(data.checkedAt)}`), onError: (e) => setMessage(getApiErrorMessage(e, "Không thể kiểm tra kết nối")) })
  const disconnect = useMutation({ mutationFn: () => adminLiveApi.disconnect(selectedId, reason.trim(), key.current), onSuccess: async () => { setMessage("Đã hủy liên kết. Đồng bộ và xử lý webhook của kết nối sẽ dừng."); key.current = crypto.randomUUID(); setReason(""); await client.invalidateQueries({ queryKey: ["admin"] }) }, onError: (e) => setMessage(getApiErrorMessage(e, "Không thể hủy liên kết")) })
  const active = tab === "connections" ? connections : tab === "sync" ? logs : webhooks
  const total = active.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / 6))
  const selected = detail.data
  return <>
    <Heading title="Theo dõi tích hợp" description="Kết nối Shopee/Lazada, lịch sử đồng bộ và webhook của các doanh nghiệp." />
    <div className="mb-5 flex gap-3">{([['connections', 'Kết nối'], ['sync', 'Lịch sử đồng bộ'], ['webhooks', 'Webhook']] as const).map(([value, label]) => <Button key={value} tone={tab === value ? "primary" : "plain"} onClick={() => { setTab(value); setPage(1) }}>{label}</Button>)}</div>
    <Card>
      {tab === "connections" ? <div className="flex flex-wrap gap-2 border-b p-4">
        <input className="input min-w-[220px] flex-1" placeholder="Tìm tên shop, doanh nghiệp..." value={input} onChange={(e) => setInput(e.target.value)} />
        <select className="input w-36" value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1) }}><option value="">Tất cả kênh</option><option>Shopee</option><option>Lazada</option></select>
        <select className="input w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="">Tất cả trạng thái</option>{Object.values(connectionStatuses).map((label) => <option key={label}>{label}</option>)}</select>
      </div> : <div className="flex items-center gap-3 border-b p-4 text-xs"><span>{connectionId ? "Đang lọc theo kết nối đã chọn" : "Tất cả kết nối"}</span>{connectionId && <Button tone="plain" onClick={() => { setConnectionId(""); setPage(1) }}>Bỏ lọc kết nối</Button>}</div>}
      {active.isLoading ? <p className="p-6 text-xs">Đang tải dữ liệu...</p> : active.isError ? <p className="p-6 text-xs text-[#c65248]">{getApiErrorMessage(active.error, "Không thể tải dữ liệu tích hợp")}</p> : <>
        {tab === "connections" && <DataTable headers={["Doanh nghiệp / Chi nhánh", "Kênh", "Trạng thái", "Đồng bộ gần nhất", ""]} rows={(connections.data?.items ?? []).map((row) => [
          <div><b>{row.business}</b><p className="mt-1 text-[#829591]">{row.branch}</p></div>, row.channel,
          <Badge tone={row.statusCode === "connected" ? "green" : row.statusCode === "disconnected" ? "gray" : "amber"}>{row.status}</Badge>, row.lastSync,
          <Button tone="plain" onClick={() => { setSelectedId(row.id); setReason(""); setMessage(""); key.current = crypto.randomUUID() }}>Chi tiết</Button>
        ])} />}
        {tab === "sync" && !USE_MOCK_ADMIN && <DataTable headers={["Mã / Loại", "Kết nối", "Trạng thái", "Số lần thử", "Thông điệp", "Thời gian"]} rows={(logs.data?.items ?? []).map((row) => [
          `${row.code} · ${row.jobType}`, row.connectionId, <Badge tone={row.status === "completed" ? "green" : row.status === "failed_permanent" || row.status === "dead_lettered" ? "red" : "amber"}>{syncStatuses[row.status] ?? row.status}</Badge>, String(row.attemptCount), row.errorMessage ?? row.errorCode ?? "—", adminDateTime(row.startedAt)
        ])} />}
        {tab === "webhooks" && !USE_MOCK_ADMIN && <DataTable headers={["Sự kiện", "Kênh", "Trạng thái", "Thông điệp", "Thời gian nhận", "Mã webhook"]} rows={(webhooks.data?.items ?? []).map((row) => [
          row.eventType, row.provider, <Badge tone={row.status === "processed" ? "green" : "amber"}>{webhookStatuses[row.status] ?? row.status}</Badge>, row.errorMessage ?? "—", adminDateTime(row.receivedAt), row.externalEventId ?? row.id
        ])} />}
        {USE_MOCK_ADMIN && tab !== "connections" && <p className="p-6 text-xs">Lịch sử tổng hợp dùng API thật. Dữ liệu minh họa nằm trong chi tiết kết nối.</p>}
        {!total && <p className="p-6 text-xs text-[#829591]">Không có dữ liệu phù hợp.</p>}
      </>}
      <div className="flex items-center justify-end gap-3 p-4 text-xs"><span>{total} bản ghi</span><Button tone="plain" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</Button><span>{page}/{pages}</span><Button tone="plain" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</Button></div>
    </Card>
    {selectedId && <div className="fixed inset-0 z-40 bg-[#284341]/25" onClick={() => setSelectedId("")}><aside className="absolute right-0 top-0 h-full w-full max-w-[660px] overflow-y-auto bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-between"><h2 className="text-xl font-bold">Chi tiết kết nối</h2><Button tone="plain" onClick={() => setSelectedId("")}>Đóng</Button></div>
      {detail.isLoading && <p className="py-5 text-xs">Đang tải...</p>}{detail.isError && <p className="py-5 text-xs text-[#c65248]">Không thể tải chi tiết kết nối.</p>}
      {selected && <div className="space-y-6 py-5">
        <h3 className="font-bold">{selected.shopName}</h3><Badge tone={selected.statusCode === "connected" ? "green" : "amber"}>{selected.status}</Badge>
        <InfoGrid items={[["Doanh nghiệp", selected.business], ["Chi nhánh", selected.internalBranch], ["Kênh", selected.channel], ["Shop ID", selected.shopId], ["Kết nối lúc", selected.connectedAt], ["Đồng bộ gần nhất", selected.lastSync], ["Token", selected.tokenStatus], ["Hạn token", selected.tokenExpiresAt]]} />
        <div className="flex flex-wrap gap-2">{selected.scopes.map((scope) => <Badge key={scope} tone="gray">{scope}</Badge>)}</div>
        {selected.stats && <InfoGrid items={[["SKU đã ánh xạ / Tổng SKU", `${selected.stats.mappedSkus}/${selected.stats.totalSkus}`], ["Đồng bộ hôm nay / Thất bại", `${selected.stats.jobsToday}/${selected.stats.jobsFailedToday}`]]} />}
        {selected.lastErrorMessage && <p className="text-xs text-[#c65248]">{selected.lastErrorMessage}</p>}
        {!USE_MOCK_ADMIN && <><Button disabled={check.isPending || disconnect.isPending} onClick={() => check.mutate()}>{check.isPending ? "Đang kiểm tra..." : "Kiểm tra kết nối"}</Button>
          <label className="block text-xs font-bold">Lý do hủy liên kết<textarea className="input mt-2" maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); key.current = crypto.randomUUID() }} /></label>
          <Button tone="danger" disabled={!reason.trim() || disconnect.isPending || selected.statusCode === "disconnected"} onClick={() => { if (window.confirm("Hủy liên kết sẽ dừng đồng bộ và webhook. Tiếp tục?")) disconnect.mutate() }}>Hủy liên kết</Button></>}
        {message && <p role="status" className="text-xs">{message}</p>}
        <div className="flex gap-2"><Button tone="plain" onClick={() => { setConnectionId(selectedId); setSelectedId(""); setTab("sync"); setPage(1) }}>Xem lịch sử đồng bộ</Button><Button tone="plain" onClick={() => { setConnectionId(selectedId); setSelectedId(""); setTab("webhooks"); setPage(1) }}>Xem webhook</Button></div>
      </div>}
    </aside></div>}
  </>
}
