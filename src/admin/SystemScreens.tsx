/* eslint-disable react/jsx-key -- JSX nodes are individual DataTable cell values; row/cell keys are added by DataTable. */
import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2, Search, X } from "lucide-react"
import { adminQueryOptions } from "@/api/admin"
import { Badge, Card, DataTable, Heading } from "./AdminUi"

export function Limits() {
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [plan, setPlan] = useState("")
  const [alert, setAlert] = useState("")
  const [page, setPage] = useState(1)
  const pageSize = 4
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [searchInput])
  const query = useQuery(adminQueryOptions.limitsPage({ search, plan, alert, page, pageSize }))
  const previousData = useRef(query.data)
  if (query.data) previousData.current = query.data
  if (query.isError)
    return (
      <>
        <Heading
          title="Hạn mức sử dụng"
          description="Theo dõi mức tiêu thụ tài nguyên theo từng doanh nghiệp."
        />
        <Card className="p-6 text-xs text-[#c65248]">
          Không thể tải dữ liệu hạn mức.
        </Card>
      </>
    )
  const rows = query.data?.items ?? previousData.current?.items ?? []
  const total = query.data?.total ?? previousData.current?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const detail = rows.find((item) => item.detail.length > 0)
  const updateFilter = (setter: (value: string) => void, value: string) => {
    setter(value)
    setPage(1)
  }
  return (
    <>
      <Heading
        title="Hạn mức sử dụng"
        description="Theo dõi mức tiêu thụ tài nguyên theo từng doanh nghiệp."
      />
      <Card>
        <div className="flex flex-wrap gap-2 border-b border-[#e8eeec] p-4">
          <label className="relative min-w-[250px] flex-1">
            <Search className="absolute left-3 top-2.5 text-[#829591]" size={14} />
            <input className="input pl-9 pr-16" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Tìm doanh nghiệp, gói..." />
            {query.isFetching && <Loader2 className="absolute right-9 top-2.5 animate-spin text-[#00876a]" size={14} />}
            {searchInput && <button type="button" aria-label="Xóa tìm kiếm hạn mức" className="absolute right-3 top-2 text-[#829591]" onClick={() => setSearchInput("")}><X size={15} /></button>}
          </label>
          <select className="input w-36" value={plan} onChange={(event) => updateFilter(setPlan, event.target.value)}>
            <option value="">Tất cả gói</option><option value="Free">Free</option><option value="Basic">Basic</option><option value="Pro">Pro</option>
          </select>
          <select className="input w-44" value={alert} onChange={(event) => updateFilter(setAlert, event.target.value)}>
            <option value="">Tất cả cảnh báo</option><option value="Bình thường">Bình thường</option><option value="Gần hạn mức">Gần hạn mức</option><option value="Vượt hạn mức">Vượt hạn mức</option>
          </select>
        </div>
        <DataTable
          headers={[
            "Doanh nghiệp",
            "Gói",
            "Chi nhánh",
            "Người dùng",
            "Sản phẩm",
            "Dung lượng",
            "Cảnh báo"
          ]}
          rows={rows.map((x) => [
            <b>{x.business}</b>,
            x.plan,
            x.branches,
            x.users,
            x.products,
            x.storage,
            <Badge
              tone={
                x.alert === "Vượt hạn mức"
                  ? "red"
                  : x.alert === "Gần hạn mức"
                    ? "amber"
                    : "green"
              }
            >
              {x.alert}
            </Badge>
          ])}
        />
        <div className="flex items-center justify-end gap-2 border-t border-[#edf1f0] p-4 text-[11px] text-[#829591]">
          <span>{total === 0 ? 0 : (page - 1) * pageSize + 1}-{Math.min(page * pageSize, total)} trong số {total}</span>
          <button type="button" disabled={page === 1} className="rounded border border-[#dfe7e5] px-2 py-1 disabled:opacity-40" onClick={() => setPage(Math.max(1, page - 1))}>‹</button>
          <span>Trang {page}/{pageCount}</span>
          <button type="button" disabled={page >= pageCount} className="rounded border border-[#dfe7e5] px-2 py-1 disabled:opacity-40" onClick={() => setPage(Math.min(pageCount, page + 1))}>›</button>
        </div>
      </Card>
      {detail && (
        <Card className="mt-4 p-6">
          <h2 className="font-bold">{detail.business} · Chi tiết sử dụng</h2>
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            {detail.detail.map((x) => (
              <div key={x.resource}>
                <div className="flex justify-between text-xs">
                  <span>{x.resource}</span>
                  <b>{x.value}</b>
                </div>
                <div className="mt-2 h-2 rounded bg-[#e6eeeb]">
                  <div
                    style={{ width: `${x.percent}%` }}
                    className={`h-2 rounded ${
                      x.percent === 100 ? "bg-[#d95f54]" : "bg-[#00876a]"
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  )
}

export { Integrations } from "./IntegrationScreen"
