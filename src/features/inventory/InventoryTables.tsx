import { useEffect, useMemo, useState } from "react"
import { ArrowDownAZ, ArrowUpAZ, Check, ClipboardCheck, Eye, PackageCheck, Pencil, Play, RotateCcw, Search, Send, Undo2, X, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CopyCodeBadge } from "@/components/ui/micro-ux"
import type { CatalogVariant } from "@/api/catalog/variants"
import type { StockIssue, StockLevel, StockReceipt, StockTransfer, Stocktake, Warehouse } from "@/api/inventory/stock"

export type InventoryTab = "stock" | "ledger" | "movements" | "thresholds" | "reconcile" | "receipts" | "issues" | "transfers" | "stocktakes" | "warehouses"
export const tabs: Array<{ id: InventoryTab; label: string }> = [
  { id: "stock", label: "Tồn kho" }, { id: "movements", label: "Biến động kho" }, { id: "thresholds", label: "Định mức" }, { id: "reconcile", label: "Đối soát" }, { id: "receipts", label: "Nhập kho" }, { id: "issues", label: "Xuất kho" }, { id: "transfers", label: "Chuyển kho" }, { id: "stocktakes", label: "Kiểm kho" }, { id: "warehouses", label: "Danh sách kho" }
]

const quantity = (value?: string | number | null) => Number(value ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 3 })
const money = (value?: number | null) => value == null ? "—" : `${value.toLocaleString("vi-VN")} ₫`
const STOCK_PAGE_SIZE = 10
const date = (value?: string | null) => value ? new Date(value).toLocaleString("vi-VN") : "—"
export const statusLabels: Record<string, string> = { DRAFT: "Nháp", PENDING_APPROVAL: "Chờ duyệt", POSTED: "Đã ghi sổ", CANCELLED: "Đã hủy", DISPATCHED: "Đang chuyển", PARTIALLY_RECEIVED: "Nhận một phần", RECEIVED: "Đã nhận", COUNTING: "Đang kiểm", APPROVED: "Đã duyệt", ACTIVE: "Hoạt động", INACTIVE: "Ngừng hoạt động" }

function Status({ value }: { value: string }) {
  const done = ["POSTED", "RECEIVED", "APPROVED", "ACTIVE"].includes(value)
  const cancelled = ["CANCELLED", "INACTIVE"].includes(value)
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${done ? "bg-emerald-50 text-emerald-700" : cancelled ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-700"}`}>{statusLabels[value] ?? value}</span>
}

function StockStatus({ level }: { level: StockLevel["level"] }) {
  const styles = {
    ok: { label: "Đủ hàng", className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", dot: "bg-emerald-500" },
    below_min: { label: "Sắp hết hàng", className: "bg-amber-50 text-amber-700 ring-amber-600/20", dot: "bg-amber-500" },
    out_of_stock: { label: "Hết hàng", className: "bg-red-50 text-red-700 ring-red-600/20", dot: "bg-red-500" }
  }[level]

  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${styles.className}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />
      {styles.label}
    </span>
  )
}

export function StockTable({ rows, loading = false, onSelectSku, onEditThreshold, onVisibleRowsChange }: {
  rows: StockLevel[]
  loading?: boolean
  onSelectSku?: (skuId: string) => void
  onEditThreshold?: (row: StockLevel) => void
  onVisibleRowsChange?: (rows: StockLevel[]) => void
}) {
  const [search, setSearch] = useState("")
  const [level, setLevel] = useState<"all" | StockLevel["level"]>("all")
  const [sortBy, setSortBy] = useState<"name" | "onHand" | "available" | "inTransit" | "avgUnitCost" | "valuationAmount">("name")
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc")
  const [currentPage, setCurrentPage] = useState(1)
  const normalizedSearch = search.trim().toLocaleLowerCase("vi")
  const filteredRows = useMemo(() => {
    const result = rows.filter((item) => {
      if (level !== "all" && item.level !== level) return false
      if (!normalizedSearch) return true
      return [item.name, item.variantLabel, item.sku, item.barcode]
        .some((value) => value?.toLocaleLowerCase("vi").includes(normalizedSearch))
    })

    return result.sort((left, right) => {
      const comparison = sortBy === "name"
        ? (left.name ?? "").localeCompare(right.name ?? "", "vi")
        : Number(left[sortBy] ?? 0) - Number(right[sortBy] ?? 0)
      return sortDirection === "asc" ? comparison : -comparison
    })
  }, [level, normalizedSearch, rows, sortBy, sortDirection])
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / STOCK_PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const firstVisibleIndex = (safePage - 1) * STOCK_PAGE_SIZE
  const paginatedRows = filteredRows.slice(firstVisibleIndex, firstVisibleIndex + STOCK_PAGE_SIZE)
  useEffect(() => { onVisibleRowsChange?.(filteredRows) }, [filteredRows, onVisibleRowsChange])
  useEffect(() => { setCurrentPage(1) }, [level, normalizedSearch, rows, sortBy, sortDirection])
  const filtering = Boolean(normalizedSearch) || level !== "all"
  const clearFilters = () => { setSearch(""); setLevel("all") }

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)]">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-56 flex-1 text-xs font-semibold text-slate-600">
            Tìm trong bảng tồn kho
            <span className="mt-1.5 flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 focus-within:border-[#16866f] focus-within:bg-white">
              <Search aria-hidden="true" size={15} className="shrink-0 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tên sản phẩm, SKU hoặc barcode"
                className="w-full bg-transparent text-xs font-normal text-slate-800 outline-none"
              />
              {search && <button type="button" aria-label="Xóa từ khóa tìm kiếm" onClick={() => setSearch("")} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>}
            </span>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Trạng thái
            <select value={level} onChange={(event) => setLevel(event.target.value as typeof level)} className="mt-1.5 block h-10 min-w-40 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#16866f] focus:bg-white">
              <option value="all">Tất cả trạng thái</option>
              <option value="ok">Đủ hàng</option>
              <option value="below_min">Sắp hết hàng</option>
              <option value="out_of_stock">Hết hàng</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Sắp xếp theo
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="mt-1.5 block h-10 min-w-44 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#16866f] focus:bg-white">
              <option value="name">Tên sản phẩm</option>
              <option value="onHand">Tồn thực tế</option>
              <option value="available">Tồn khả dụng</option>
              <option value="inTransit">Hàng đang chuyển</option>
              <option value="avgUnitCost">Giá vốn BQ</option>
              <option value="valuationAmount">Giá trị tồn</option>
            </select>
          </label>
          <Button type="button" variant="outline" aria-label={`Sắp xếp ${sortDirection === "asc" ? "tăng dần" : "giảm dần"}`} onClick={() => setSortDirection((value) => value === "asc" ? "desc" : "asc")} className="h-10 gap-2 rounded-xl border-slate-200 text-xs">
            {sortDirection === "asc" ? <ArrowUpAZ size={15} /> : <ArrowDownAZ size={15} />}
            {sortDirection === "asc" ? "Tăng dần" : "Giảm dần"}
          </Button>
        </div>
        {filtering && (
          <div className="mt-3 flex justify-end border-t border-slate-100 pt-3 text-xs text-slate-500">
            <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 font-semibold text-[#16866f] hover:underline"><X size={13} /> Xóa bộ lọc</button>
          </div>
        )}
      </section>
      <TableShell
        empty={filteredRows.length === 0}
        loading={loading}
        emptyTitle={filtering && rows.length > 0 ? "Không có SKU phù hợp" : undefined}
        emptyDescription={filtering && rows.length > 0 ? "Hãy thử từ khóa khác hoặc xóa bộ lọc hiện tại." : undefined}
      >
      <table className="w-full min-w-[1050px] table-fixed text-left text-xs [&_td]:px-3 [&_th]:px-3">
        <colgroup>
          <col className="w-[17%]" />
          <col className="w-[13%]" />
          <col className="w-[7%]" />
          <col className="w-[7%]" />
          <col className="w-[7%]" />
          <col className="w-[7%]" />
          <col className="w-[10%]" />
          <col className="w-[11%]" />
          <col className="w-[11%]" />
          <col className="w-[10%]" />
        </colgroup>
        <thead><tr>{["Sản phẩm", "SKU / Barcode", "Tồn thực tế", "Đang giữ", "Khả dụng", "Đang chuyển", "Giá vốn BQ", "Giá trị tồn", "Định mức", "Trạng thái"].map((label) => <th key={label} className={label === "Trạng thái" ? "sticky right-0 z-20 min-w-36 border-l border-slate-200 bg-slate-50 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.45)]" : label === "Giá vốn BQ" || label === "Đang giữ" ? "!pl-5 border-l border-slate-200/70" : undefined}>{label}</th>)}</tr></thead>
        <tbody>{paginatedRows.map((item) => {
          const name = item.name ?? "Chưa đồng bộ tên"
          return (
            <tr key={`${item.branchId}-${item.variantId}`} className="group">
              <td>
                {onSelectSku ? (
                  <button type="button" onClick={() => onSelectSku(item.variantId)} className="text-left font-semibold text-[#16866f] hover:underline focus-visible:underline">
                    {name}
                  </button>
                ) : <b>{name}</b>}
                {item.variantLabel && <small>{item.variantLabel}</small>}
              </td>
              <td>{item.sku ? <CopyCodeBadge code={item.sku} variant="mono" /> : "—"}{item.barcode && <small>{item.barcode}</small>}</td>
              <td className="whitespace-nowrap">{quantity(item.onHand)}</td>
              <td className="whitespace-nowrap !pl-5 border-l border-slate-100">{quantity(item.reserved)}</td>
              <td className="whitespace-nowrap font-semibold text-[#163d36]">{quantity(item.available)}</td>
              <td className="whitespace-nowrap">{item.inTransit == null ? "—" : quantity(item.inTransit)}</td>
              <td className="whitespace-nowrap !pl-5 border-l border-slate-100">{money(item.avgUnitCost)}</td>
              <td className="whitespace-nowrap font-semibold text-[#163d36]">{money(item.valuationAmount)}</td>
              <td className="align-middle">
                <div className="flex items-center justify-start gap-2">
                  <div className="min-w-0">
                    {item.minQuantity === null && item.maxQuantity === null
                      ? <span className="whitespace-nowrap">Chưa đặt</span>
                      : <><span className="whitespace-nowrap">{item.minQuantity === null ? "Tối thiểu —" : `Tối thiểu ${quantity(item.minQuantity)}`}</span><small className="whitespace-nowrap">{item.maxQuantity === null ? "Tối đa —" : `Tối đa ${quantity(item.maxQuantity)}`}</small></>}
                  </div>
                  {onEditThreshold && <button type="button" aria-label={`Sửa định mức ${name}`} onClick={() => onEditThreshold(item)} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-[#16866f] hover:underline"><Pencil size={11} /> Sửa</button>}
                </div>
              </td>
              <td className="sticky right-0 z-10 min-w-36 border-l border-slate-100 bg-white shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.45)] group-hover:bg-slate-50"><StockStatus level={item.level} /></td>
            </tr>
          )
        })}</tbody>
      </table>
      </TableShell>
      {filteredRows.length > 0 && <nav aria-label="Phân trang tồn kho" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3 text-xs text-slate-600">
        <span>Trang <b className="text-[#163d36]">{safePage}</b> / {totalPages} · {STOCK_PAGE_SIZE} SKU mỗi trang</span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} className="rounded-lg">Trang trước</Button>
          <Button type="button" variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))} className="rounded-lg">Trang sau</Button>
        </div>
      </nav>}
    </div>
  )
}

export function DocumentTable({ type, rows, warehouses, variants, pendingId, loading = false, onAction }: { type: "receipt" | "issue" | "transfer" | "stocktake"; rows: Array<StockReceipt | StockIssue | StockTransfer | Stocktake>; warehouses: Warehouse[]; variants: CatalogVariant[]; pendingId?: string; loading?: boolean; onAction: (action: string, item: StockReceipt | StockIssue | StockTransfer | Stocktake) => void }) {
  const warehouseNames = new Map(warehouses.map((item) => [item.id, item.name]))
  const variantNames = new Map(variants.map((item) => [item.variantId, item.skuCode]))
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("ALL")
  const [sort, setSort] = useState("NEWEST")
  const [page, setPage] = useState(1)
  const keyword = search.trim().toLocaleLowerCase("vi")
  const filteredRows = useMemo(() => rows.filter((row) => {
    if (status !== "ALL" && row.status !== status) return false
    if (!keyword) return true
    const route = "fromWarehouseId" in row
      ? `${warehouseNames.get(row.fromWarehouseId) ?? ""} ${warehouseNames.get(row.toWarehouseId) ?? ""}`
      : warehouseNames.get(row.warehouseId) ?? ""
    const products = row.items.map((item) => variantNames.get(item.skuId) ?? item.skuId).join(" ")
    return [row.code, route, products, row.note].some((value) => value?.toLocaleLowerCase("vi").includes(keyword))
  }).sort((left, right) => sort === "OLDEST"
    ? new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
    : new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()), [keyword, rows, sort, status, variantNames, warehouseNames])
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / STOCK_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = filteredRows.slice((safePage - 1) * STOCK_PAGE_SIZE, safePage * STOCK_PAGE_SIZE)
  useEffect(() => setPage(1), [keyword, sort, status])

  return <div className="space-y-3">
    <section className="rounded-2xl border border-slate-200/80 bg-white/95 p-4">
      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-[240px] flex-1"><span className="sr-only">Tìm phiếu kho</span><Search size={15} className="absolute left-3 top-3 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Mã phiếu, kho hoặc SKU..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-[#16866f]" /></label>
        <label><span className="sr-only">Lọc trạng thái phiếu</span><select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="ALL">Tất cả trạng thái</option>{[...new Set(rows.map((row) => row.status))].map((value) => <option key={value} value={value}>{statusLabels[value] ?? value}</option>)}</select></label>
        <label><span className="sr-only">Sắp xếp phiếu</span><select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="NEWEST">Mới nhất</option><option value="OLDEST">Cũ nhất</option></select></label>
      </div>
    </section>
    <TableShell empty={filteredRows.length === 0} loading={loading} emptyTitle={rows.length ? "Không tìm thấy phiếu phù hợp" : undefined} emptyDescription={rows.length ? "Hãy thử từ khóa hoặc trạng thái khác." : undefined}><table className="w-full min-w-[960px] text-left text-sm"><thead><tr><th>Mã phiếu</th><th>{type === "transfer" ? "Tuyến kho" : "Kho"}</th><th>Sản phẩm</th><th>Tổng số lượng</th><th>Trạng thái</th><th>Ngày tạo</th><th className="text-right">Thao tác</th></tr></thead><tbody>{paginatedRows.map((row) => {
      const first = row.items[0]
      const totalQty = row.items.reduce((total, item) => total + Number(type === "transfer" ? item.transferQty : type === "stocktake" ? item.snapshotOnHandQty : item.qty ?? 0), 0)
      const route = "fromWarehouseId" in row ? `${warehouseNames.get(row.fromWarehouseId) ?? row.fromWarehouseId} → ${warehouseNames.get(row.toWarehouseId) ?? row.toWarehouseId}` : warehouseNames.get(row.warehouseId) ?? row.warehouseId
      const firstProduct = variantNames.get(first?.skuId ?? "") ?? (first?.skuId ? `${first.skuId.slice(0, 8)}…` : "—")
      return <tr key={row.id}><td><b>{row.code}</b><small>{row.items.length} dòng hàng</small></td><td>{route}</td><td>{firstProduct}{row.items.length > 1 && <small>+{row.items.length - 1} sản phẩm khác</small>}</td><td>{quantity(totalQty)}</td><td><Status value={row.status} /></td><td>{date(row.createdAt)}</td><td><div className="flex justify-end gap-1"><Button type="button" variant="ghost" size="sm" disabled={pendingId === row.id} onClick={() => onAction("view", row)} className="gap-1 text-slate-500"><Eye size={14} />Chi tiết</Button>{actions(type, row.status).map((action) => <Button key={action.id} type="button" variant={action.primary ? "default" : "ghost"} size="sm" disabled={pendingId === row.id} onClick={() => onAction(action.id, row)} className={action.primary ? "bg-[#16866f] text-white hover:bg-[#0f705d]" : "text-slate-500"}>{action.icon}{action.label}</Button>)}</div></td></tr>
    })}</tbody></table></TableShell>
    {filteredRows.length > 0 && <nav aria-label="Phân trang phiếu kho" className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600"><span>Trang <b>{safePage}</b> / {totalPages} · {STOCK_PAGE_SIZE} phiếu mỗi trang</span><div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Trang trước</Button><Button type="button" variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Trang sau</Button></div></nav>}
  </div>
}

function actions(type: "receipt" | "issue" | "transfer" | "stocktake", status: string) {
  if (type === "receipt" && status === "DRAFT") return [{ id: "submit", label: "Gửi duyệt", icon: <Send size={14} />, primary: true }, { id: "post", label: "Ghi sổ ngay", icon: <PackageCheck size={14} /> }, { id: "cancel", label: "Hủy", icon: <XCircle size={14} /> }]
  if (type === "receipt" && status === "PENDING_APPROVAL") return [{ id: "approve", label: "Duyệt", icon: <Check size={14} />, primary: true }, { id: "reject", label: "Trả lại", icon: <Undo2 size={14} /> }, { id: "cancel", label: "Hủy", icon: <XCircle size={14} /> }]
  if (type === "issue" && status === "DRAFT") return [{ id: "post", label: "Ghi sổ", icon: <PackageCheck size={14} />, primary: true }, { id: "cancel", label: "Hủy", icon: <XCircle size={14} /> }]
  if (type === "transfer" && status === "DRAFT") return [{ id: "dispatch", label: "Xuất chuyển", icon: <Play size={14} />, primary: true }, { id: "cancel", label: "Hủy", icon: <XCircle size={14} /> }]
  if (type === "transfer" && ["DISPATCHED", "PARTIALLY_RECEIVED"].includes(status)) return [{ id: "receive", label: "Nhận hàng", icon: <Check size={14} />, primary: true }, { id: "cancel", label: "Hủy", icon: <RotateCcw size={14} /> }]
  if (type === "stocktake" && status === "DRAFT") return [{ id: "count", label: "Nhập số đếm", icon: <ClipboardCheck size={14} />, primary: true }, { id: "cancel", label: "Hủy", icon: <XCircle size={14} /> }]
  if (type === "stocktake" && status === "COUNTING") return [{ id: "count", label: "Sửa số đếm", icon: <ClipboardCheck size={14} /> }, { id: "approve", label: "Duyệt", icon: <Check size={14} />, primary: true }, { id: "cancel", label: "Hủy", icon: <XCircle size={14} /> }]
  return []
}

export function WarehouseTable({ rows, loading = false, onEdit }: { rows: Warehouse[]; loading?: boolean; onEdit?: (warehouse: Warehouse) => void }) {
  return <TableShell empty={rows.length === 0} loading={loading}><table className="w-full min-w-[820px] text-left text-sm"><thead><tr><th>Mã kho</th><th>Tên kho</th><th>Loại</th><th>Địa chỉ</th><th>Mặc định</th><th>Trạng thái</th><th></th></tr></thead><tbody>{rows.map((item) => <tr key={item.id}><td className="font-semibold">{item.code}</td><td>{item.name}</td><td>{{ BRANCH: "Chi nhánh", CENTRAL: "Trung tâm", QUARANTINE: "Cách ly" }[item.kind]}</td><td>{item.address ?? "—"}</td><td>{item.isDefault ? "Có" : "Không"}</td><td><Status value={item.status} /></td><td className="text-right">{onEdit && <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(item)} className="gap-1 text-slate-500"><Pencil size={14} />Sửa</Button>}</td></tr>)}</tbody></table></TableShell>
}

function TableShell({ empty, loading = false, emptyTitle = "Chưa có dữ liệu trong phân hệ này", emptyDescription = "Dữ liệu phiếu kho hoặc tồn kho sẽ hiển thị tại đây khi phát sinh giao dịch.", children }: { empty: boolean; loading?: boolean; emptyTitle?: string; emptyDescription?: string; children: React.ReactNode }) {
  if (loading && empty) {
    return <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)]">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />)}</div>
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)] backdrop-blur-sm">
      <div className="inventory-table overflow-x-auto scroll-smooth">
        {children}
        {!loading && empty && (
          <div className="flex flex-col items-center justify-center p-12 text-center text-sm text-slate-400">
            <PackageCheck size={32} className="mb-2 text-slate-300" />
            <p className="font-semibold text-slate-600">{emptyTitle}</p>
            <p className="mt-1 text-xs text-slate-400">{emptyDescription}</p>
          </div>
        )}
      </div>
    </section>
  )
}
