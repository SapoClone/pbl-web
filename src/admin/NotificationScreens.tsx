/* eslint-disable react/jsx-key -- DataTable supplies cell keys. */
import { useEffect, useState, type FormEvent } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Search, X } from "lucide-react"
import { adminApi, adminQueryOptions, type AnnouncementAudience, type CreateNotificationInput } from "@/api/admin"
import { adminLiveApi } from "@/api/admin/adminLiveApi"
import { getApiErrorMessage } from "@/api/axios"
import { USE_MOCK_ADMIN } from "@/config/env-config"
import { Badge, Button, Card, DataTable, Heading } from "./AdminUi"

const href = (screen: string) => `/admin/${screen}`
const statusTone = (status: string) => status === "Bản nháp" ? "gray" as const : status === "Đã lên lịch" ? "amber" as const : "green" as const

function TenantAudiencePicker({
  businesses,
  selectedIds,
  onChange,
  isLoading,
  isError
}: {
  businesses: { subscriptionId: string; name: string }[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
  isLoading: boolean
  isError: boolean
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const selectedBusinesses = selectedIds.map((id) => businesses.find((business) => business.subscriptionId === id) ?? { subscriptionId: id, name: id })
  const filteredBusinesses = businesses.filter((business) => business.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))

  const toggleBusiness = (id: string) => {
    if (selectedIds.includes(id)) onChange(selectedIds.filter((selectedId) => selectedId !== id))
    else if (selectedIds.length < 500) onChange([...selectedIds, id])
  }

  return <div className="space-y-2">
    <label htmlFor="tenant-audience-picker" className="block text-xs font-bold">Chọn doanh nghiệp (tối đa 500)</label>
    <div className="relative">
      <button
        id="tenant-audience-picker"
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen(!open)}
        className="input flex min-h-10 items-center justify-between gap-3 text-left font-normal"
      >
        <span>{selectedIds.length ? `Đã chọn ${selectedIds.length} doanh nghiệp` : "Tìm và chọn doanh nghiệp"}</span>
        <span aria-hidden="true" className="text-[#829591]">{open ? "⌃" : "⌄"}</span>
      </button>
      {open && <div className="absolute z-20 mt-1 w-full rounded-md border border-[#dfe7e5] bg-white p-2 shadow-lg">
        <label className="relative block">
          <Search size={14} className="absolute left-3 top-2.5 text-[#829591]" />
          <input
            type="search"
            className="input pl-9"
            placeholder="Tìm doanh nghiệp..."
            aria-label="Tìm doanh nghiệp"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div role="listbox" aria-label="Danh sách doanh nghiệp" aria-multiselectable="true" className="mt-2 max-h-48 overflow-y-auto">
          {isLoading ? <p className="p-3 text-xs text-[#829591]">Đang tải doanh nghiệp...</p>
            : filteredBusinesses.length ? filteredBusinesses.map((business) => {
              const selected = selectedIds.includes(business.subscriptionId)
              return <button
                key={business.subscriptionId}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={!selected && selectedIds.length >= 500}
                onClick={() => toggleBusiness(business.subscriptionId)}
                className="flex w-full items-center gap-2 rounded p-2 text-left text-xs hover:bg-[#f3f6f5] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded border ${selected ? "border-[#00876a] bg-[#00876a] text-white" : "border-[#cbd6d3]"}`}>{selected ? "✓" : ""}</span>
                <span className="truncate">{business.name}</span>
              </button>
            }) : <p className="p-3 text-xs text-[#829591]">Không tìm thấy doanh nghiệp.</p>}
        </div>
        <div className="flex items-center justify-between border-t border-[#edf1f0] pt-2">
          <span className="text-[11px] text-[#829591]">{selectedIds.length}/500 đã chọn</span>
          <button type="button" className="text-xs font-semibold text-[#00876a]" onClick={() => setOpen(false)}>Đóng</button>
        </div>
      </div>}
    </div>
    {selectedBusinesses.length > 0 && <div className="flex flex-wrap gap-2">
      {selectedBusinesses.map((business) => <span key={business.subscriptionId} className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#e5f3ed] py-1 pl-3 pr-1 text-[11px] text-[#006f57]">
        <span className="max-w-56 truncate">{business.name}</span>
        <button type="button" aria-label={`Bỏ chọn ${business.name}`} onClick={() => toggleBusiness(business.subscriptionId)} className="rounded-full p-1 hover:bg-[#cce7dc]"><X size={12} /></button>
      </span>)}
    </div>}
    {isError && <p role="alert" className="text-xs text-[#c65248]">{businesses.length ? "Không thể cập nhật danh sách; đang hiển thị dữ liệu đã tải trước đó." : "Không thể tải doanh nghiệp."}</p>}
  </div>
}

export function Notifications() {
  const [input, setInput] = useState("")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [type, setType] = useState("")
  const [time, setTime] = useState<"all" | "today" | "7d" | "30d">("all")
  const [page, setPage] = useState(1)
  useEffect(() => { const timer = setTimeout(() => { setSearch(input.trim()); setPage(1) }, 350); return () => clearTimeout(timer) }, [input])
  const query = useQuery(adminQueryOptions.notificationsPage({ search, status, type, time, page, pageSize: 6 }))
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 6))
  return <>
    <Heading title="Thông báo hệ thống" description="Quản lý thông báo trong ứng dụng gửi đến doanh nghiệp." action={<Button href={href("notification-new")}>Soạn thông báo</Button>} />
    <Card>
      <div className="flex flex-wrap gap-2 border-b p-4">
        <input className="input min-w-[220px] flex-1" placeholder="Tìm tiêu đề..." value={input} onChange={(e) => setInput(e.target.value)} />
        <select className="input w-40" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}><option value="">Tất cả loại</option>{["Bảo trì", "Cập nhật", "Hướng dẫn"].map((v) => <option key={v}>{v}</option>)}</select>
        <select className="input w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="">Tất cả trạng thái</option>{["Bản nháp", "Đã lên lịch", "Đã gửi"].map((v) => <option key={v}>{v}</option>)}</select>
        <select className="input w-40" value={time} onChange={(e) => { setTime(e.target.value as typeof time); setPage(1) }}><option value="all">Tất cả thời gian</option><option value="today">Hôm nay</option><option value="7d">7 ngày qua</option><option value="30d">30 ngày qua</option></select>
      </div>
      {query.isLoading ? <p className="p-6 text-xs">Đang tải...</p> : query.isError ? <p className="p-6 text-xs text-[#c65248]">Không thể tải thông báo.</p> : !query.data?.items.length ? <p className="p-6 text-xs">Không tìm thấy thông báo.</p> : <DataTable headers={["Tiêu đề", "Đối tượng nhận", "Loại", "Trạng thái", "Thời gian", ""]} rows={query.data.items.map((x) => [
        <b>{x.title}</b>, x.audience, x.type, <Badge tone={statusTone(x.status)}>{x.status}</Badge>, x.sentAt,
        <Link className="text-[#00876a]" to={`${href(x.status === "Bản nháp" ? "notification-new" : "notification-detail")}?notificationId=${encodeURIComponent(x.id)}`}>{x.status === "Bản nháp" ? "Chỉnh sửa" : "Xem chi tiết"}</Link>
      ])} />}
      <div className="flex items-center justify-end gap-3 p-4 text-xs"><span>{query.data?.total ?? 0} thông báo</span><Button tone="plain" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</Button><span>{page}/{pages}</span><Button tone="plain" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</Button></div>
    </Card>
  </>
}

export function NotificationDetail() {
  const id = new URLSearchParams(window.location.search).get("notificationId") ?? ""
  const query = useQuery(adminQueryOptions.notificationDetail(id))
  const client = useQueryClient()
  const [message, setMessage] = useState("")
  const cancel = useMutation({ mutationFn: () => adminApi.cancelNotification(id), onSuccess: async () => { await client.invalidateQueries({ queryKey: ["admin"] }); setMessage("Đã hủy lịch gửi, thông báo trở về bản nháp.") }, onError: (e) => setMessage(getApiErrorMessage(e, "Không thể hủy lịch gửi")) })
  const item = query.data
  if (!id || query.isError) return <Card className="p-6">Không thể tải thông báo.</Card>
  if (!item) return <Card className="p-6">Đang tải thông báo...</Card>
  return <><Heading title={item.title} description="Chi tiết thông báo" /><Card className="space-y-5 p-6">
    <div className="flex gap-2"><Badge tone={statusTone(item.status)}>{item.status}</Badge><Badge tone="gray">{item.type}</Badge></div>
    <p className="text-xs">Đối tượng: {item.audience}</p><p className="text-xs">Thời gian: {item.sentAt}</p>
    {item.recipientCount !== undefined && <p className="text-xs">Số doanh nghiệp nhận: {item.recipientCount}</p>}
    <p className="whitespace-pre-wrap text-sm leading-6">{item.content}</p>
    {message && <p role="status" className="text-xs">{message}</p>}
    <div className="flex gap-2"><Button tone="plain" href={href("notifications")}>Quay lại</Button>
      {item.status === "Đã lên lịch" && <Button tone="danger" disabled={cancel.isPending} onClick={() => cancel.mutate()}>Hủy lịch gửi</Button>}
      {item.status === "Bản nháp" && <Button href={`${href("notification-new")}?notificationId=${encodeURIComponent(id)}`}>Chỉnh sửa bản nháp</Button>}
    </div>
  </Card></>
}

const localDateTime = (value?: string | null) => {
  if (!value) return ""
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function NotificationForm({ notify }: { notify: (message: string) => void }) {
  const originalId = new URLSearchParams(window.location.search).get("notificationId") ?? ""
  const [id, setId] = useState(originalId)
  const draft = useQuery(adminQueryOptions.notificationDetail(originalId))
  const plans = useQuery(adminQueryOptions.plans())
  const client = useQueryClient()
  const navigate = useNavigate()
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [type, setType] = useState("Bảo trì")
  const [audienceType, setAudienceType] = useState<AnnouncementAudience["type"]>("all")
  const [planCodes, setPlanCodes] = useState<string[]>([])
  const [providers, setProviders] = useState<string[]>([])
  const [tenantIds, setTenantIds] = useState<string[]>([])
  const [scheduled, setScheduled] = useState(false)
  const [scheduledAt, setScheduledAt] = useState("")
  const businesses = useQuery({ ...adminQueryOptions.businesses(), enabled: audienceType === "tenants" })
  useEffect(() => {
    const item = draft.data
    if (!item) return
    setTitle(item.title); setContent(item.content); setType(item.type)
    const audience = item.audienceConfig ?? { type: "all" }
    setAudienceType(audience.type)
    if (audience.type === "plan") setPlanCodes(audience.planCodes)
    if (audience.type === "integration_provider") setProviders(audience.providers)
    if (audience.type === "tenants") setTenantIds(audience.tenantIds)
    setScheduled(Boolean(item.scheduledAt)); setScheduledAt(localDateTime(item.scheduledAt))
  }, [draft.data])
  const audience: AnnouncementAudience = audienceType === "plan" ? { type: "plan", planCodes }
    : audienceType === "integration_provider" ? { type: "integration_provider", providers }
      : audienceType === "tenants" ? { type: "tenants", tenantIds } : { type: "all" }
  const validAudience = audience.type === "all" || (audience.type === "plan" ? planCodes.length > 0 : audience.type === "tenants" ? tenantIds.length > 0 : providers.length > 0)
  const preview = useQuery({ queryKey: ["admin", "audience-preview", audience], queryFn: () => adminLiveApi.audiencePreview(audience), enabled: !USE_MOCK_ADMIN && validAudience, retry: false })
  const save = useMutation({
    mutationFn: async (send: boolean) => {
      if (!title.trim() || !content.trim() || !validAudience) throw new Error("Vui lòng nhập đủ nội dung và đối tượng nhận.")
      if (scheduled && (!scheduledAt || new Date(scheduledAt).getTime() <= Date.now())) throw new Error("Lịch gửi phải ở tương lai.")
      const input: CreateNotificationInput = { title: title.trim(), content: content.trim(), type, audience: audienceType, audienceConfig: audience,
        plan: planCodes[0], scheduledAt: scheduled ? scheduledAt : undefined }
      const saved = await adminApi.saveNotificationDraft(input, id || undefined)
      setId(saved.id)
      // Keep the draft id even if sending fails, so retry cannot create another announcement.
      window.history.replaceState(null, "", `${href("notification-new")}?notificationId=${encodeURIComponent(saved.id)}`)
      if (send) await adminApi.sendNotification(saved.id, input.scheduledAt)
      return send
    },
    onSuccess: async (sent) => {
      await client.invalidateQueries({ queryKey: ["admin"] })
      notify(sent ? scheduled ? "Đã lên lịch thông báo" : "Đã gửi thông báo" : "Đã lưu bản nháp")
      if (sent) await navigate({ to: href("notifications") })
    },
    onError: (e) => { void client.invalidateQueries({ queryKey: ["admin", "notifications"] }); notify(getApiErrorMessage(e, "Không thể lưu hoặc gửi thông báo")) }
  })
  const remove = useMutation({ mutationFn: () => adminApi.deleteNotification(id), onSuccess: async () => { await client.invalidateQueries({ queryKey: ["admin"] }); await navigate({ to: href("notifications") }) }, onError: (e) => notify(getApiErrorMessage(e, "Không thể xóa bản nháp")) })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(true) }
  if (originalId && draft.isError) return <Card className="p-6 text-xs text-[#c65248]">Không thể tải bản nháp.</Card>
  if (originalId && !draft.data) return <Card className="p-6">Đang tải bản nháp...</Card>
  if (draft.data && draft.data.status !== "Bản nháp") return <Card className="p-6">Chỉ có thể chỉnh sửa bản nháp. Hãy hủy lịch gửi trước nếu thông báo đã lên lịch.</Card>
  const busy = save.isPending || remove.isPending
  return <><Heading title={id ? "Chỉnh sửa bản nháp" : "Soạn thông báo"} description="Thông báo xuất hiện trong ứng dụng của các doanh nghiệp nhận." />
    <form onSubmit={submit}><Card className="space-y-5 p-6">
      <label className="block text-xs font-bold">Tiêu đề<input className="input mt-2" maxLength={200} required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="block text-xs font-bold">Loại<select className="input mt-2" value={type} onChange={(e) => setType(e.target.value)}>{["Bảo trì", "Cập nhật", "Hướng dẫn"].map((v) => <option key={v}>{v}</option>)}</select></label>
      <label className="block text-xs font-bold">Nội dung<textarea className="input mt-2 min-h-44" required maxLength={10000} value={content} onChange={(e) => setContent(e.target.value)} /></label>
      <label className="block text-xs font-bold">Đối tượng nhận<select className="input mt-2" value={audienceType} onChange={(e) => setAudienceType(e.target.value as typeof audienceType)}><option value="all">Toàn bộ doanh nghiệp</option><option value="plan">Theo gói dịch vụ</option><option value="integration_provider">Theo kênh tích hợp</option><option value="tenants">Chọn doanh nghiệp</option></select></label>
      {audienceType === "plan" && <label className="block text-xs">Chọn các gói<select multiple className="input mt-2 min-h-24" value={planCodes} onChange={(e) => setPlanCodes(Array.from(e.target.selectedOptions, (o) => o.value))}>{plans.data?.filter((p) => p.code).map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select>{plans.isError && <span>Không thể tải gói dịch vụ.</span>}</label>}
      {audienceType === "integration_provider" && <label className="block text-xs">Chọn các kênh<select multiple className="input mt-2" value={providers} onChange={(e) => setProviders(Array.from(e.target.selectedOptions, (o) => o.value))}><option value="shopee">Shopee</option><option value="lazada">Lazada</option></select></label>}
      {audienceType === "tenants" && <TenantAudiencePicker
        businesses={businesses.data ?? []}
        selectedIds={tenantIds}
        onChange={setTenantIds}
        isLoading={businesses.isLoading}
        isError={businesses.isError}
      />}
      {!USE_MOCK_ADMIN && <p className="text-xs text-[#829591]">{preview.isError ? "Chưa thể ước tính số doanh nghiệp nhận." : preview.data !== undefined ? `Ước tính: ${preview.data} doanh nghiệp. Đối tượng được xác định lại khi gửi.` : "Đang ước tính đối tượng nhận..."}</p>}
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={scheduled} onChange={(e) => setScheduled(e.target.checked)} />Lên lịch gửi</label>
      {scheduled && <label className="block text-xs">Ngày và giờ gửi<input className="input mt-2" type="datetime-local" required value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} /></label>}
      <div className="flex flex-wrap justify-end gap-2"><Button tone="plain" href={href("notifications")}>Quay lại</Button>{id && <Button tone="danger" disabled={busy} onClick={() => { if (window.confirm("Xóa bản nháp này?")) remove.mutate() }}>Xóa bản nháp</Button>}<Button tone="plain" disabled={busy} onClick={() => save.mutate(false)}>Lưu bản nháp</Button><Button type="submit" disabled={busy}>{busy ? "Đang xử lý..." : scheduled ? "Lên lịch thông báo" : "Gửi thông báo"}</Button></div>
    </Card></form>
  </>
}
