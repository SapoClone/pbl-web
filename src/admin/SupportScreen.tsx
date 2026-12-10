/* eslint-disable react/jsx-key -- DataTable supplies cell keys. */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import Axios from "axios"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { adminQueryOptions, type AdminSupportSessionStart } from "@/api/admin"
import { adminDateTime, adminLiveApi } from "@/api/admin/adminLiveApi"
import { gatewayBaseURL, getApiErrorMessage } from "@/api/axios"
import { USE_MOCK_ADMIN } from "@/config/env-config"
import { Badge, Button, Card, DataTable, Heading } from "./AdminUi"

// This client has no admin interceptors, no refresh token and never persists the support token.
function SupportViewer({ session, onClose }: { session: AdminSupportSessionStart; onClose: () => void }) {
  const [remaining, setRemaining] = useState(0)
  const [tab, setTab] = useState<"tenant" | "branches" | "products">("tenant")
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const client = useMemo(() => Axios.create({ baseURL: gatewayBaseURL, headers: { Authorization: `Bearer ${session.accessToken}` } }), [session.accessToken])
  useEffect(() => {
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((new Date(session.expiresAt).getTime() - Date.now()) / 1000))
      setRemaining(seconds)
      if (!seconds) onClose()
    }
    tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer)
  }, [session.expiresAt, onClose])
  useEffect(() => {
    const controller = new AbortController()
    const paths = { tenant: "/platform/api/v1/tenants/current", branches: "/platform/api/v1/branches", products: "/catalog/api/v1/products" }
    setLoading(true); setError(""); setData([])
    client.get(paths[tab], { params: tab === "tenant" ? undefined : { page, limit: 10 }, signal: controller.signal })
      .then(({ data: body }) => setData(tab === "tenant" ? [body] : body.data))
      .catch((e) => {
        if (controller.signal.aborted) return
        if (Axios.isAxiosError(e) && e.response?.status === 401) onClose()
        else setError(getApiErrorMessage(e, "Không thể tải dữ liệu hỗ trợ"))
      }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [client, tab, page, onClose])
  const end = useMutation({ mutationFn: async () => { await client.post(`/platform/api/v1/admin/support-sessions/${encodeURIComponent(session.id)}/end`) }, onSuccess: onClose, onError: (e) => setError(getApiErrorMessage(e, "Không thể kết thúc phiên")) })
  return <Card className="mt-5 p-5">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded bg-[#fff2dc] p-4 text-xs">
      <div><b>Phiên hỗ trợ chỉ đọc · {session.tenant.name}</b><p className="mt-1">{session.admin.name} · Còn {Math.floor(remaining / 60)} phút {remaining % 60} giây</p></div>
      <Button tone="danger" disabled={end.isPending} onClick={() => end.mutate()}>Kết thúc phiên</Button>
    </div>
    <div className="mb-4 flex gap-2">{([['tenant', 'Doanh nghiệp'], ['branches', 'Chi nhánh'], ['products', 'Sản phẩm']] as const).map(([value, label]) => <Button key={value} tone={tab === value ? "primary" : "plain"} onClick={() => { setTab(value); setPage(1) }}>{label}</Button>)}</div>
    {loading ? <p className="text-xs">Đang tải...</p> : error ? <p role="alert" className="text-xs text-[#c65248]">{error}</p> : <DataTable headers={["Tên", "Mã", "Trạng thái"]} rows={data.map((row) => [String(row.name ?? "—"), String(row.code ?? row.subdomain ?? "—"), String(row.status ?? "—")])} />}
    {tab !== "tenant" && <div className="mt-4 flex justify-end gap-2"><Button tone="plain" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Trang trước</Button><span className="self-center text-xs">Trang {page}</span><Button tone="plain" disabled={data.length < 10 || loading} onClick={() => setPage(page + 1)}>Trang sau</Button></div>}
  </Card>
}

export function Support({ notify }: { notify: (message: string) => void }) {
  const [tenantId, setTenantId] = useState(() => new URLSearchParams(window.location.search).get("businessId") ?? "")
  const [reason, setReason] = useState("")
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [session, setSession] = useState<AdminSupportSessionStart | null>(null)
  const key = useRef(crypto.randomUUID())
  const queryClient = useQueryClient()
  const businesses = useQuery(adminQueryOptions.businesses())
  const history = useQuery({ queryKey: ["admin", "support-sessions", page, status], queryFn: () => adminLiveApi.supportSessions({ page, pageSize: 6, status }), enabled: !USE_MOCK_ADMIN, refetchInterval: 30000 })
  const start = useMutation({ mutationFn: async () => {
    const result = await adminLiveApi.startSupport({ tenantId, reason: reason.trim() }, key.current)
    setSession(result)
    key.current = crypto.randomUUID()
    // Do not return the token to React Query's mutation cache or auth/localStorage.
  }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["admin", "support-sessions"] }); notify("Đã mở phiên hỗ trợ chỉ đọc") }, onError: (e) => notify(getApiErrorMessage(e, "Không thể mở phiên hỗ trợ")) })
  const end = useMutation({ mutationFn: (id: string) => adminLiveApi.endSupport(id), onSuccess: async (_, id) => { if (session?.id === id) setSession(null); await queryClient.invalidateQueries({ queryKey: ["admin", "support-sessions"] }) }, onError: (e) => notify(getApiErrorMessage(e, "Không thể kết thúc phiên")) })
  const closeViewer = useMemo(() => () => { setSession(null); void queryClient.invalidateQueries({ queryKey: ["admin", "support-sessions"] }) }, [queryClient])
  const submit = (e: FormEvent) => { e.preventDefault(); start.mutate() }
  const pages = Math.max(1, Math.ceil((history.data?.total ?? 0) / 6))
  return <>
    <Heading title="Hỗ trợ kỹ thuật" description="Mở phiên chỉ đọc để kiểm tra thông tin doanh nghiệp, chi nhánh và sản phẩm." />
    <Card className="p-6"><form onSubmit={submit} className="space-y-5">
      <label className="block text-xs font-bold">Doanh nghiệp<select required className="input mt-2" value={tenantId} disabled={Boolean(session)} onChange={(e) => { setTenantId(e.target.value); key.current = crypto.randomUUID() }}><option value="">Chọn doanh nghiệp</option>{businesses.data?.map((b) => <option key={b.subscriptionId} value={b.subscriptionId}>{b.name}</option>)}</select></label>
      {businesses.isError && <p className="text-xs text-[#c65248]">Không thể tải danh sách doanh nghiệp.</p>}
      <label className="block text-xs font-bold">Lý do truy cập<textarea required maxLength={500} className="input mt-2 min-h-24" value={reason} disabled={Boolean(session)} onChange={(e) => { setReason(e.target.value); key.current = crypto.randomUUID() }} /></label>
      <p className="text-xs text-[#829591]">Phiên có thời hạn 60 phút. Không thể tạo, sửa hoặc xóa dữ liệu. Hãy kết thúc phiên trước khi rời trang.</p>
      <Button type="submit" disabled={USE_MOCK_ADMIN || !tenantId || !reason.trim() || Boolean(session) || start.isPending}>{start.isPending ? "Đang mở..." : "Bắt đầu phiên chỉ đọc"}</Button>
      {USE_MOCK_ADMIN && <p className="text-xs">Phiên hỗ trợ yêu cầu kết nối API thật.</p>}
    </form></Card>
    {session && <SupportViewer session={session} onClose={closeViewer} />}
    <Card className="mt-5"><div className="flex items-center justify-between p-5"><h2 className="font-bold">Lịch sử phiên hỗ trợ</h2><select className="input w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="">Tất cả trạng thái</option><option value="active">Đang hoạt động</option><option value="ended">Đã kết thúc</option><option value="expired">Đã hết hạn</option></select></div>
      {history.isLoading ? <p className="p-5 text-xs">Đang tải...</p> : history.isError ? <p className="p-5 text-xs text-[#c65248]">Không thể tải lịch sử phiên.</p> : <DataTable headers={["Phiên", "Doanh nghiệp", "Người hỗ trợ", "Bắt đầu", "Kết thúc / Hết hạn", "Trạng thái", ""]} rows={(history.data?.items ?? []).map((row) => [
        row.code, row.tenant.name, row.admin.name, adminDateTime(row.startedAt), adminDateTime(row.endedAt ?? row.expiresAt),
        <Badge tone={row.status === "active" ? "green" : "gray"}>{row.status === "active" ? "Đang hoạt động" : row.status === "expired" ? "Đã hết hạn" : "Đã kết thúc"}</Badge>,
        row.status === "active" ? <Button tone="danger" disabled={end.isPending} onClick={() => end.mutate(row.id)}>Kết thúc</Button> : "—"
      ])} />}
      <div className="flex items-center justify-end gap-3 p-4 text-xs"><span>{history.data?.total ?? 0} phiên</span><Button tone="plain" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</Button><span>{page}/{pages}</span><Button tone="plain" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</Button></div>
    </Card>
  </>
}
