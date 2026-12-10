import { useId, useMemo, useState, type FormEvent } from "react"
import { AlertTriangle, CheckCircle2, RefreshCw, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { CatalogVariant } from "@/api/catalog/variants"
import type { ReconciliationReport, SkuStock, StockMovement, StockThreshold, StockTransfer, Warehouse, WarehouseStock } from "@/api/inventory/stock"

const qty = (value: string | number | null | undefined) => Number(value ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 3 })
const money = (value: number) => `${value.toLocaleString("vi-VN")} ₫`
const date = (value: string) => new Date(value).toLocaleString("vi-VN")
const variantMap = (variants: CatalogVariant[]) => new Map(variants.map((item) => [item.variantId, `${item.name}${item.label ? ` - ${item.label}` : ""} (${item.skuCode})`]))

const movementFilters = [
  { value: "RECEIPT", label: "Nhập kho", types: ["RECEIPT", "RECEIPT_IN", "PURCHASE_RECEIPT", "MANUAL_RECEIPT", "RETURN_IN", "RETURN_RECEIPT"] },
  { value: "ISSUE", label: "Xuất kho", types: ["ISSUE", "ISSUE_OUT", "MANUAL_ISSUE"] },
  { value: "TRANSFER_OUT", label: "Chuyển đi", types: ["TRANSFER_OUT", "TRANSFER_DISPATCH"] },
  { value: "TRANSFER_IN", label: "Chuyển đến", types: ["TRANSFER_IN", "TRANSFER_RECEIPT"] },
  { value: "SALE", label: "Bán hàng", types: ["SALE", "SALE_COMMIT", "SALE_ISSUE"] },
  { value: "STOCKTAKE", label: "Kiểm kho", types: ["STOCKTAKE", "STOCKTAKE_ADJUSTMENT"] },
  { value: "ADJUSTMENT", label: "Điều chỉnh", types: ["ADJUSTMENT", "ADJUSTMENT_IN", "ADJUSTMENT_OUT", "REVERSAL"] }
] as const

const movementLabel = (type: string) => movementFilters.find((filter) => filter.types.some((item) => item === type.toUpperCase()))?.label ?? type

const referenceFilters = [
  { value: "RECEIPT", label: "Phiếu nhập", types: ["STOCK_RECEIPT", "RECEIPT", "PURCHASE_RECEIPT"] },
  { value: "ISSUE", label: "Phiếu xuất", types: ["STOCK_ISSUE", "ISSUE"] },
  { value: "TRANSFER", label: "Phiếu chuyển", types: ["STOCK_TRANSFER", "TRANSFER"] },
  { value: "STOCKTAKE", label: "Phiếu kiểm", types: ["STOCK_TAKE", "STOCKTAKE"] },
  { value: "ORDER", label: "Đơn hàng", types: ["SALE", "SALE_ORDER", "SALES_ORDER", "ORDER", "POS_ORDER"] }
] as const

const referenceLabel = (type: string | null) => type
  ? referenceFilters.find((filter) => filter.types.some((item) => item === type.toUpperCase()))?.label ?? type
  : "—"
const localDateValue = (value: Date) => {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, "0")
  const day = String(value.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function Shell({ empty, emptyMessage = "Chưa có dữ liệu.", children }: { empty: boolean; emptyMessage?: string; children: React.ReactNode }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="inventory-table overflow-x-auto">{children}{empty && <p className="p-10 text-center text-sm text-slate-500">{emptyMessage}</p>}</div></section>
}

function SkuWarehouseTable({ rows, selectedWarehouseId }: { rows: WarehouseStock[]; selectedWarehouseId?: string }) {
  return (
    <Shell empty={rows.length === 0}>
      <table className="w-full min-w-[660px] text-left text-sm">
        <thead><tr><th>Kho</th><th>Tồn</th><th>Đang giữ</th><th>Khả dụng</th><th>Đang chuyển</th><th>Giá vốn</th><th>Giá trị tồn</th></tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={row.id} className={row.warehouseId === selectedWarehouseId ? "bg-[#e6f5ee]/60" : undefined}>
            <td>{row.warehouseName}<small>{row.warehouseCode}</small></td>
            <td>{qty(row.onHandQty)}</td>
            <td>{qty(row.reservedQty)}</td>
            <td className="font-semibold text-[#163d36]">{qty(row.availableQty)}</td>
            <td>{qty(row.inTransitQty)}</td>
            <td>{money(row.avgUnitCost)}</td>
            <td>{money(row.valuationAmount)}</td>
          </tr>
        ))}</tbody>
      </table>
    </Shell>
  )
}

export function SkuStockModal({ data, selectedWarehouseId, selectedWarehouseName, loading = !data, error, onClose }: {
  data?: SkuStock
  selectedWarehouseId?: string
  selectedWarehouseName?: string
  loading?: boolean
  error?: string
  onClose: () => void
}) {
  const selectedBalance = data?.warehouses.find((row) => row.warehouseId === selectedWarehouseId)
  const warehouseName = selectedWarehouseName ?? selectedBalance?.warehouseName ?? selectedWarehouseId

  return (
    <Modal title="Chi tiết tồn kho theo SKU" onClose={onClose}>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!error && loading && <p role="status" className="p-8 text-center text-sm text-slate-500">Đang tải chi tiết tồn kho...</p>}
      {!error && !loading && data && <>
        {warehouseName && <section className="mb-5 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
          <h3 className="mb-3 text-sm font-semibold text-[#163d36]">Kho đang chọn · {warehouseName}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Summary label="Tồn thực tế" value={qty(selectedBalance?.onHandQty)} />
            <Summary label="Đang giữ" value={qty(selectedBalance?.reservedQty)} />
            <Summary label="Khả dụng" value={qty(selectedBalance?.availableQty)} />
            <Summary label="Đang chuyển" value={qty(selectedBalance?.inTransitQty)} />
            <Summary label="Giá vốn" value={selectedBalance ? money(selectedBalance.avgUnitCost) : "—"} />
            <Summary label="Giá trị tồn" value={money(selectedBalance?.valuationAmount ?? 0)} />
          </div>
          {!selectedBalance && <p className="mt-3 text-xs text-slate-600">SKU này chưa có số dư tại kho đã chọn.</p>}
        </section>}
        <h3 className="mb-3 text-sm font-semibold text-[#163d36]">Tổng các kho</h3>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Summary label="Tổng tồn" value={qty(data.totalOnHandQty)} />
          <Summary label="Đang giữ" value={qty(data.totalReservedQty)} />
          <Summary label="Khả dụng" value={qty(data.totalAvailableQty)} />
          <Summary label="Đang chuyển" value={qty(data.totalInTransitQty)} />
          <Summary label="Giá trị tồn" value={money(data.totalValuationAmount)} />
        </div>
        <SkuWarehouseTable rows={data.warehouses} selectedWarehouseId={selectedWarehouseId} />
      </>}
    </Modal>
  )
}

export function MovementTable({ rows, variants }: { rows: StockMovement[]; variants: CatalogVariant[] }) {
  const [search, setSearch] = useState("")
  const [movementFilter, setMovementFilter] = useState("ALL")
  const [referenceFilter, setReferenceFilter] = useState("ALL")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [sortBy, setSortBy] = useState("NEWEST")
  const variantsById = useMemo(() => new Map(variants.map((item) => [item.variantId, item])), [variants])
  const names = useMemo(() => variantMap(variants), [variants])
  const normalizedSearch = search.trim().toLocaleLowerCase("vi")
  const filteredRows = useMemo(() => rows.filter((row) => {
    const selectedTypes = movementFilters.find((filter) => filter.value === movementFilter)?.types
    if (selectedTypes && !selectedTypes.some((type) => type === row.movementType.toUpperCase())) return false
    const selectedReferences = referenceFilters.find((filter) => filter.value === referenceFilter)?.types
    const referenceType = row.referenceType?.toUpperCase()
    if (selectedReferences && (!referenceType || !selectedReferences.some((type) => type === referenceType))) return false
    const occurredAt = new Date(row.occurredAt).getTime()
    if (fromDate && occurredAt < new Date(`${fromDate}T00:00:00`).getTime()) return false
    if (toDate && occurredAt > new Date(`${toDate}T23:59:59.999`).getTime()) return false
    if (!normalizedSearch) return true
    const variant = variantsById.get(row.skuId)
    return [variant?.name, variant?.label, variant?.skuCode, row.skuId]
      .some((value) => value?.toLocaleLowerCase("vi").includes(normalizedSearch))
  }).sort((left, right) => {
    if (sortBy === "OLDEST") return new Date(left.occurredAt).getTime() - new Date(right.occurredAt).getTime()
    if (sortBy === "QUANTITY") return Math.abs(Number(right.qtyDelta)) - Math.abs(Number(left.qtyDelta))
    if (sortBy === "COST") return Number(right.unitCost) - Number(left.unitCost)
    return new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime()
  }), [fromDate, movementFilter, normalizedSearch, referenceFilter, rows, sortBy, toDate, variantsById])

  const selectRecentDays = (days: number) => {
    const today = new Date()
    const from = new Date(today)
    from.setDate(today.getDate() - (days - 1))
    setFromDate(localDateValue(from))
    setToDate(localDateValue(today))
  }

  return <div className="space-y-3">
    <section className="rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)]">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-64 flex-1 text-xs font-semibold text-slate-600">
          Tìm kiếm sản phẩm / SKU
          <span className="mt-1.5 flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 focus-within:border-[#16866f] focus-within:bg-white">
            <Search aria-hidden="true" size={15} className="shrink-0 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nhập tên sản phẩm hoặc SKU" className="w-full bg-transparent text-xs font-normal text-slate-800 outline-none" />
            {search && <button type="button" aria-label="Xóa từ khóa tìm kiếm biến động" onClick={() => setSearch("")} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>}
          </span>
        </label>
        <label className="min-w-48 text-xs font-semibold text-slate-600">
          Loại biến động
          <select aria-label="Lọc loại biến động" value={movementFilter} onChange={(event) => setMovementFilter(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-normal text-slate-800 outline-none focus:border-[#16866f] focus:bg-white">
            <option value="ALL">Tất cả loại biến động</option>
            {movementFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
          </select>
        </label>
        <label className="min-w-48 text-xs font-semibold text-slate-600">
          Loại chứng từ
          <select aria-label="Lọc loại chứng từ" value={referenceFilter} onChange={(event) => setReferenceFilter(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-normal text-slate-800 outline-none focus:border-[#16866f] focus:bg-white">
            <option value="ALL">Tất cả loại chứng từ</option>
            {referenceFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
          </select>
        </label>
        <label className="min-w-48 text-xs font-semibold text-slate-600">
          Sắp xếp
          <select aria-label="Sắp xếp biến động" value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-normal text-slate-800 outline-none focus:border-[#16866f] focus:bg-white">
            <option value="NEWEST">Mới nhất</option>
            <option value="OLDEST">Cũ nhất</option>
            <option value="QUANTITY">Số lượng thay đổi lớn nhất</option>
            <option value="COST">Giá vốn cao nhất</option>
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
        <label className="text-xs font-semibold text-slate-600">Từ ngày<input aria-label="Từ ngày" type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} className="mt-1.5 block h-10 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-normal text-slate-800 outline-none focus:border-[#16866f] focus:bg-white" /></label>
        <label className="text-xs font-semibold text-slate-600">Đến ngày<input aria-label="Đến ngày" type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} className="mt-1.5 block h-10 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-normal text-slate-800 outline-none focus:border-[#16866f] focus:bg-white" /></label>
        <div className="flex h-10 items-center gap-1.5" aria-label="Khoảng thời gian nhanh">
          <Button type="button" variant="outline" size="sm" onClick={() => selectRecentDays(1)}>Hôm nay</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => selectRecentDays(7)}>7 ngày</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => selectRecentDays(30)}>30 ngày</Button>
          {(fromDate || toDate) && <Button type="button" variant="ghost" size="sm" onClick={() => { setFromDate(""); setToDate("") }}>Xóa ngày</Button>}
        </div>
        <span className="pb-3 text-xs text-slate-500">Hiển thị <b className="text-[#163d36]">{filteredRows.length}</b> / {rows.length} biến động</span>
      </div>
    </section>
    <Shell empty={!filteredRows.length} emptyMessage={(normalizedSearch || movementFilter !== "ALL" || referenceFilter !== "ALL" || fromDate || toDate) && rows.length ? "Không tìm thấy biến động phù hợp." : undefined}>
      <table className="w-full min-w-[1100px] text-left text-sm"><thead><tr><th>Thời gian</th><th>Sản phẩm</th><th>Loại biến động</th><th>Tồn trước</th><th>Thay đổi</th><th>Tồn sau</th><th>Giá vốn giao dịch</th><th>Chứng từ</th><th>Lý do</th></tr></thead><tbody>{filteredRows.map((row) => <tr key={row.id}><td>{date(row.occurredAt)}</td><td className="font-medium">{names.get(row.skuId) ?? row.skuId}</td><td>{movementLabel(row.movementType)}</td><td>{qty(row.qtyBefore)}</td><td className={Number(row.qtyDelta) >= 0 ? "font-semibold text-emerald-600" : "font-semibold text-red-600"}>{Number(row.qtyDelta) > 0 ? "+" : ""}{qty(row.qtyDelta)}</td><td>{qty(row.onHandAfter)}</td><td>{money(row.unitCost)}</td><td>{referenceLabel(row.referenceType)}<small>{row.referenceId ? `${row.referenceId.slice(0, 8)}…` : ""}</small></td><td>{row.reason ?? "—"}</td></tr>)}</tbody></table>
    </Shell>
  </div>
}

export function ThresholdTable({ rows, variants, warehouses, onEdit }: { rows: StockThreshold[]; variants: CatalogVariant[]; warehouses: Warehouse[]; onEdit: (row: StockThreshold) => void }) {
  const names = variantMap(variants)
  const warehouseNames = new Map(warehouses.map((item) => [item.id, item.name]))
  return <Shell empty={!rows.length}><table className="w-full min-w-[900px] text-left text-sm"><thead><tr><th>Sản phẩm</th><th>Kho</th><th>Khả dụng</th><th>Tối thiểu</th><th>Tối đa</th><th>Cảnh báo</th><th></th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td className="font-medium">{names.get(row.skuId) ?? row.skuId}</td><td>{warehouseNames.get(row.warehouseId) ?? row.warehouseId}</td><td>{qty(row.availableQty)}</td><td>{qty(row.minQty)}</td><td>{row.maxQty === null ? "—" : qty(row.maxQty)}</td><td>{row.isAlert ? <span className="inline-flex items-center gap-1 text-amber-600"><AlertTriangle size={14} /> Cần nhập thêm</span> : <span className="text-emerald-600">Bình thường</span>}</td><td className="text-right"><Button variant="ghost" size="sm" onClick={() => onEdit(row)}>Sửa</Button></td></tr>)}</tbody></table></Shell>
}

export function ThresholdForm({ warehouses, variants, initial, pending, error, onClose, onSubmit }: { warehouses: Warehouse[]; variants: CatalogVariant[]; initial?: StockThreshold | null; pending: boolean; error?: string; onClose: () => void; onSubmit: (value: { warehouseId: string; skuId: string; minQty: string; maxQty?: string | null }) => Promise<void> }) {
  const [warehouseId, setWarehouseId] = useState(initial?.warehouseId ?? warehouses[0]?.id ?? "")
  const [skuId, setSkuId] = useState(initial?.skuId ?? "")
  const [minQty, setMinQty] = useState(initial?.minQty ?? "")
  const [maxQty, setMaxQty] = useState(initial?.maxQty ?? "")
  const submit = async (event: FormEvent) => { event.preventDefault(); await onSubmit({ warehouseId, skuId, minQty: Number(minQty).toFixed(3), maxQty: maxQty ? Number(maxQty).toFixed(3) : null }) }
  return <Modal title="Thiết lập định mức tồn" onClose={onClose}><form onSubmit={submit} className="grid gap-4 sm:grid-cols-2"><Field label="Kho"><select required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}><option value="">Chọn kho</option>{warehouses.filter((item) => item.status === "ACTIVE").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Sản phẩm"><select required disabled={Boolean(initial)} value={skuId} onChange={(e) => setSkuId(e.target.value)}><option value="">Chọn sản phẩm</option>{variants.map((item) => <option key={item.variantId} value={item.variantId}>{item.name} ({item.skuCode})</option>)}</select></Field><Field label="Tồn tối thiểu"><input required min="0" step="0.001" type="number" value={minQty} onChange={(e) => setMinQty(e.target.value)} /></Field><Field label="Tồn tối đa"><input min="0" step="0.001" type="number" value={maxQty} onChange={(e) => setMaxQty(e.target.value)} /></Field>{error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}<Actions pending={pending} onClose={onClose} label="Lưu định mức" /></form></Modal>
}

export function TransferReceiveForm({ transfer, variants, pending, error, onClose, onSubmit }: { transfer: StockTransfer; variants: CatalogVariant[]; pending: boolean; error?: string; onClose: () => void; onSubmit: (value: { items: Array<{ skuId: string; receivedQty: string; discrepancyQty?: string; discrepancyReason?: string }>; resolveDiscrepancy?: boolean }) => Promise<void> }) {
  const [values, setValues] = useState(() => Object.fromEntries(transfer.items.map((item) => [item.skuId, { received: item.inTransitRemainingQty ?? item.transferQty ?? "0", discrepancy: "", reason: "" }])))
  const [resolve, setResolve] = useState(false)
  const names = variantMap(variants)
  const submit = async (event: FormEvent) => { event.preventDefault(); await onSubmit({ items: transfer.items.map((item) => ({ skuId: item.skuId, receivedQty: Number(values[item.skuId].received || 0).toFixed(3), ...(values[item.skuId].discrepancy ? { discrepancyQty: Number(values[item.skuId].discrepancy).toFixed(3), discrepancyReason: values[item.skuId].reason } : {}) })), resolveDiscrepancy: resolve }) }
  return <Modal title={`Nhận chuyển kho ${transfer.code}`} onClose={onClose}><form onSubmit={submit} className="grid gap-3"><p className="text-sm text-slate-500">Có thể nhận từng phần. Nếu thiếu hoặc hư hỏng, nhập số chênh lệch và lý do.</p>{transfer.items.map((item) => <div key={item.skuId} className="grid gap-3 rounded-lg border border-slate-100 p-3 sm:grid-cols-3"><p className="text-sm font-medium sm:col-span-3">{names.get(item.skuId) ?? item.skuId}</p><Field label="Thực nhận"><input required min="0" step="0.001" type="number" value={values[item.skuId].received} onChange={(e) => setValues((v) => ({ ...v, [item.skuId]: { ...v[item.skuId], received: e.target.value } }))} /></Field><Field label="Chênh lệch"><input min="0" step="0.001" type="number" value={values[item.skuId].discrepancy} onChange={(e) => setValues((v) => ({ ...v, [item.skuId]: { ...v[item.skuId], discrepancy: e.target.value } }))} /></Field><Field label="Lý do"><input value={values[item.skuId].reason} onChange={(e) => setValues((v) => ({ ...v, [item.skuId]: { ...v[item.skuId], reason: e.target.value } }))} /></Field></div>)}<label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={resolve} onChange={(e) => setResolve(e.target.checked)} /> Xác nhận đã xử lý xong chênh lệch</label>{error && <p className="text-sm text-red-600">{error}</p>}<Actions pending={pending} onClose={onClose} label="Xác nhận nhận hàng" /></form></Modal>
}

export function ReconciliationPanel({ report, pending, onRun }: { report?: ReconciliationReport; pending: boolean; onRun: () => void }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-5"><div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-[#163d36]">Đối soát dữ liệu tồn kho</h2><p className="mt-1 max-w-2xl text-sm text-slate-500">So sánh số dư hiện tại với sổ biến động, lượng hàng đang giữ và hàng đang chuyển. Thao tác này chỉ lập báo cáo, không tự sửa dữ liệu.</p></div><Button disabled={pending} onClick={onRun} className="gap-2 bg-[#16866f] text-white"><RefreshCw size={15} className={pending ? "animate-spin" : ""} />{pending ? "Đang đối soát" : "Chạy đối soát"}</Button></div>{!report ? <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">Chưa có báo cáo trong phiên làm việc này.</p> : <><div className={`mb-4 flex items-center gap-2 rounded-lg p-4 text-sm ${report.consistent ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{report.consistent ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}Đã kiểm tra {report.checkedBalancesCount} số dư; phát hiện {report.mismatchesCount} chênh lệch lúc {date(report.checkedAt)}.</div><Shell empty={!report.mismatches.length}><table className="w-full min-w-[850px] text-left text-sm"><thead><tr><th>Kho</th><th>SKU</th><th>Loại lệch</th><th>Số dư</th><th>Kỳ vọng</th><th>Chênh lệch</th></tr></thead><tbody>{report.mismatches.map((row, index) => <tr key={`${row.warehouseId}-${row.skuId}-${row.kind}-${index}`}><td>{row.warehouseId}</td><td>{row.skuId}</td><td>{row.kind}</td><td>{qty(row.balanceValue)}</td><td>{qty(row.expectedValue)}</td><td className="font-semibold text-red-600">{qty(row.delta)}</td></tr>)}</tbody></table></Shell></>}</section>
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const titleId = useId()
  return <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-[#163d36]/35 p-4 pt-14 backdrop-blur-sm">
    <section role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl">
      <div className="mb-5 flex justify-between">
        <h2 id={titleId} className="text-lg font-semibold text-[#163d36]">{title}</h2>
        <button type="button" aria-label="Đóng" onClick={onClose}><X size={20} /></button>
      </div>
      {children}
    </section>
  </div>
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="text-xs font-medium text-slate-600">{label}<div className="mt-1 [&>*]:h-10 [&>*]:w-full [&>*]:rounded-lg [&>*]:border [&>*]:border-slate-200 [&>*]:bg-white [&>*]:px-3 [&>*]:text-sm">{children}</div></label> }
function Actions({ pending, onClose, label }: { pending: boolean; onClose: () => void; label: string }) { return <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Hủy</Button><Button type="submit" disabled={pending} className="bg-[#16866f] text-white">{pending ? "Đang lưu..." : label}</Button></div> }
function Summary({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-semibold text-[#163d36]">{value}</p></div> }
