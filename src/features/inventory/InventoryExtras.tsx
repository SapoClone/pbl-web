import { useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { CatalogVariant } from "@/api/catalog/variants"
import type { Branch } from "@/api/platform/branches"
import type { LedgerEntry, StockIssue, StockLevel, StockReceipt, Stocktake, StockTransfer, Warehouse } from "@/api/inventory/stock"
import { variantText } from "./VariantPicker"
import { statusLabels } from "./InventoryTables"

const qty = (value: string | number | null | undefined) => Number(value ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 3 })
const date = (value?: string | null) => value ? new Date(value).toLocaleString("vi-VN") : "—"
const inputClass = "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#16866f]"

export function QuickThresholdModal({ row, pending, error, onClose, onSubmit }: {
  row: StockLevel
  pending: boolean
  error?: string
  onClose: () => void
  onSubmit: (value: { minQty: string; maxQty: string | null }) => void
}) {
  const [minQty, setMinQty] = useState(row.minQuantity?.toString() ?? "0")
  const [maxQty, setMaxQty] = useState(row.maxQuantity?.toString() ?? "")
  const [localError, setLocalError] = useState("")
  const productName = row.name ?? row.sku ?? row.variantId

  return <Modal title="Sửa định mức" onClose={onClose}>
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault()
      const min = Number(minQty), max = maxQty === "" ? null : Number(maxQty)
      if (!Number.isFinite(min) || min < 0 || (max !== null && (!Number.isFinite(max) || max < 0))) return setLocalError("Định mức phải là số không âm.")
      if (max !== null && max < min) return setLocalError("Tồn tối đa phải lớn hơn hoặc bằng tồn tối thiểu.")
      setLocalError("")
      onSubmit({ minQty: min.toFixed(3), maxQty: max === null ? null : max.toFixed(3) })
    }}>
      <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600 sm:col-span-2">
        <b className="block text-sm text-[#163d36]">{productName}</b>
        {row.variantLabel && <span className="mt-1 block text-slate-500">{row.variantLabel}</span>}
      </div>
      <Field label="Tồn tối thiểu"><input required min="0" step="0.001" type="number" value={minQty} onChange={(event) => setMinQty(event.target.value)} /></Field>
      <Field label="Tồn tối đa"><input min="0" step="0.001" type="number" value={maxQty} onChange={(event) => setMaxQty(event.target.value)} placeholder="Không giới hạn" /></Field>
      {(localError || error) && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{localError || error}</p>}
      <Actions pending={pending} onClose={onClose} label="Lưu định mức" />
    </form>
  </Modal>
}

export function LedgerTable({ rows, variants, branches }: { rows: LedgerEntry[]; variants: CatalogVariant[]; branches: Branch[] }) {
  const variantNames = new Map(variants.map((item) => [item.variantId, `${item.name} (${item.skuCode})`]))
  const branchNames = new Map(branches.map((item) => [item.id, item.name]))
  const refs: Record<string, string> = { receipt: "Nhập kho", issue: "Xuất kho", transfer_out: "Chuyển đi", transfer_in: "Chuyển đến", stock_take: "Kiểm kho", sale: "Bán hàng", sale_shortfall: "Thiếu hàng", reservation_release: "Hoàn giữ hàng" }
  return <TableShell empty={!rows.length}><table className="w-full min-w-[980px] text-left text-sm"><thead><tr><th>Thời gian</th><th>Chi nhánh</th><th>Sản phẩm</th><th>Loại</th><th>Thay đổi</th><th>Tồn sau</th><th>Chứng từ</th><th>Người thực hiện</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{date(row.createdAt)}</td><td>{branchNames.get(row.branchId ?? "") ?? "—"}</td><td><b>{variantNames.get(row.variantId) ?? row.sku ?? row.variantId}</b></td><td>{refs[row.refType] ?? row.refType}</td><td className={row.changeQty < 0 ? "font-semibold text-red-600" : "font-semibold text-emerald-700"}>{row.changeQty > 0 ? "+" : ""}{qty(row.changeQty)}</td><td>{qty(row.balanceAfter)}</td><td>{row.refCode ?? row.refId ?? "—"}</td><td>{row.actor?.name ?? row.actor?.id?.slice(0, 8) ?? "Hệ thống"}</td></tr>)}</tbody></table></TableShell>
}

type Document = StockReceipt | StockIssue | StockTransfer | Stocktake

export function ReceiptActionModal({ receipt, action, pending, error, onClose, onConfirm }: { receipt: StockReceipt; action: "reject" | "cancel"; pending: boolean; error?: string; onClose: () => void; onConfirm: (reason?: string) => void }) {
  const [reason, setReason] = useState("")
  const rejecting = action === "reject"
  return <Modal title={rejecting ? `Trả lại phiếu ${receipt.code}` : `Hủy phiếu ${receipt.code}`} onClose={onClose}>
    <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (!rejecting || reason.trim()) onConfirm(reason.trim() || undefined) }}>
      <p className="text-sm text-slate-600">{rejecting ? "Phiếu sẽ trở về trạng thái nháp. Hãy nhập lý do để người tạo biết nội dung cần kiểm tra." : "Phiếu sẽ chuyển sang trạng thái đã hủy và không thể ghi sổ."}</p>
      {rejecting && <Field label="Lý do trả lại"><textarea required value={reason} onChange={(event) => setReason(event.target.value)} className="min-h-24 py-2" placeholder="Nhập nội dung cần điều chỉnh..." /></Field>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Actions pending={pending} onClose={onClose} label={rejecting ? "Xác nhận trả lại" : "Xác nhận hủy phiếu"} />
    </form>
  </Modal>
}

export function DocumentDetailModal({ document, warehouses, variants, onClose }: { document: Document; warehouses: Warehouse[]; variants: CatalogVariant[]; onClose: () => void }) {
  const warehouseNames = new Map(warehouses.map((item) => [item.id, item.name]))
  const variantNames = new Map(variants.map((item) => [item.variantId, variantText(item)]))
  const route = "fromWarehouseId" in document ? `${warehouseNames.get(document.fromWarehouseId) ?? document.fromWarehouseId} → ${warehouseNames.get(document.toWarehouseId) ?? document.toWarehouseId}` : warehouseNames.get(document.warehouseId) ?? document.warehouseId
  // the API fills received/difference/reason only for transfers and stocktakes
  const transfer = "fromWarehouseId" in document
  const stocktake = !transfer && !("sourceType" in document) && !("reasonCode" in document)
  const receipt = "sourceType" in document
  const counted = (value?: string | null) => value == null ? "—" : qty(value)
  return <Modal title={`Chi tiết phiếu ${document.code}`} onClose={onClose}><div className="mb-4 grid gap-3 sm:grid-cols-3"><Info label="Kho / tuyến kho" value={route} /><Info label="Trạng thái" value={statusLabels[document.status] ?? document.status} /><Info label="Ngày tạo" value={date(document.createdAt)} /><Info label="Ghi chú" value={document.note ?? "—"} /></div><TableShell empty={!document.items.length}><table className={`w-full text-left text-sm ${transfer || stocktake ? "min-w-[650px]" : ""}`}><thead><tr><th>Sản phẩm</th><th>{stocktake ? "Tồn hệ thống" : "Số lượng"}</th>{receipt && <th>Đơn giá</th>}{(transfer || stocktake) && <><th>{stocktake ? "Đã đếm" : "Đã nhận"}</th><th>Chênh lệch</th><th>Lý do</th></>}</tr></thead><tbody>{document.items.map((item, index) => <tr key={item.id ?? `${item.skuId}-${index}`}><td>{variantNames.get(item.skuId) ?? item.skuId}</td><td>{qty(item.qty ?? item.transferQty ?? item.snapshotOnHandQty)}</td>{receipt && <td className="whitespace-nowrap">{item.unitCost == null ? "—" : `${item.unitCost.toLocaleString("vi-VN")} ₫`}</td>}{(transfer || stocktake) && <><td>{counted(item.receivedQty ?? item.countedQty)}</td><td>{counted(item.discrepancyQty ?? item.varianceQty)}</td><td>{item.discrepancyReason ?? item.reason ?? "—"}</td></>}</tr>)}</tbody></table></TableShell></Modal>
}

export function WarehouseEditModal({ warehouse, branches, pending, error, onClose, onSubmit }: { warehouse: Warehouse; branches: Branch[]; pending: boolean; error?: string; onClose: () => void; onSubmit: (value: Partial<Pick<Warehouse, "name" | "kind" | "branchId" | "isDefault" | "address" | "status">>) => void }) {
  const [name, setName] = useState(warehouse.name), [kind, setKind] = useState(warehouse.kind), [branchId, setBranchId] = useState(warehouse.branchId ?? ""), [address, setAddress] = useState(warehouse.address ?? ""), [isDefault, setIsDefault] = useState(warehouse.isDefault), [status, setStatus] = useState(warehouse.status)
  return <Modal title={`Cập nhật kho ${warehouse.code}`} onClose={onClose}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); onSubmit({ name: name.trim(), kind, branchId: kind === "BRANCH" ? branchId : null, address: address.trim() || null, isDefault, status }) }}><Field label="Tên kho"><input required value={name} onChange={(event) => setName(event.target.value)} /></Field><Field label="Loại kho"><select value={kind} onChange={(event) => setKind(event.target.value as Warehouse["kind"])}><option value="BRANCH">Kho chi nhánh</option><option value="CENTRAL">Kho trung tâm</option><option value="QUARANTINE">Kho cách ly</option></select></Field>{kind === "BRANCH" && <Field label="Chi nhánh"><select required value={branchId} onChange={(event) => setBranchId(event.target.value)}><option value="">Chọn chi nhánh</option>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>}<Field label="Trạng thái"><select value={status} onChange={(event) => setStatus(event.target.value as Warehouse["status"])}><option value="ACTIVE">Hoạt động</option><option value="INACTIVE">Ngừng hoạt động</option></select></Field><div className="sm:col-span-2"><Field label="Địa chỉ"><input value={address} onChange={(event) => setAddress(event.target.value)} /></Field></div><label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2"><input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} /> Đặt làm kho mặc định</label>{error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}<Actions pending={pending} onClose={onClose} label="Lưu thay đổi" /></form></Modal>
}

export function BranchThresholdModal({ branches, variants, pending, error, onClose, onSubmit }: { branches: Branch[]; variants: CatalogVariant[]; pending: boolean; error?: string; onClose: () => void; onSubmit: (value: { branchId: string; variantId: string; minQuantity: number; maxQuantity?: number | null }) => void }) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? ""), [variantId, setVariantId] = useState(""), [min, setMin] = useState(""), [max, setMax] = useState("")
  return <Modal title="Định mức tồn theo chi nhánh" onClose={onClose}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); onSubmit({ branchId, variantId, minQuantity: Number(min), maxQuantity: max ? Number(max) : null }) }}><Field label="Chi nhánh"><select required value={branchId} onChange={(event) => setBranchId(event.target.value)}>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Sản phẩm"><select required value={variantId} onChange={(event) => setVariantId(event.target.value)}><option value="">Chọn sản phẩm</option>{variants.map((item) => <option key={item.variantId} value={item.variantId}>{item.name} ({item.skuCode})</option>)}</select></Field><Field label="Tồn tối thiểu"><input required min="0" step="0.001" type="number" value={min} onChange={(event) => setMin(event.target.value)} /></Field><Field label="Tồn tối đa"><input min="0" step="0.001" type="number" value={max} onChange={(event) => setMax(event.target.value)} /></Field>{error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}<Actions pending={pending} onClose={onClose} label="Lưu định mức" /></form></Modal>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) { return <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-[#163d36]/35 p-4 pt-14 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-5 flex justify-between"><h2 className="text-lg font-semibold text-[#163d36]">{title}</h2><button type="button" aria-label="Đóng" onClick={onClose}><X size={20} /></button></div>{children}</section></div> }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="text-xs font-medium text-slate-600">{label}<div className="mt-1 [&>*]:h-10 [&>*]:w-full [&>*]:rounded-lg [&>*]:border [&>*]:border-slate-200 [&>*]:px-3 [&>*]:text-sm">{children}</div></label> }
function Actions({ pending, onClose, label }: { pending: boolean; onClose: () => void; label: string }) { return <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Hủy</Button><Button type="submit" disabled={pending} className="bg-[#16866f] text-white">{pending ? "Đang lưu..." : label}</Button></div> }
function Info({ label, value }: { label: string; value: string }) { return <div><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-medium text-[#163d36]">{value}</p></div> }
function TableShell({ empty, children }: { empty: boolean; children: React.ReactNode }) { return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="inventory-table overflow-x-auto">{children}{empty && <p className="p-10 text-center text-sm text-slate-500">Chưa có dữ liệu.</p>}</div></section> }
