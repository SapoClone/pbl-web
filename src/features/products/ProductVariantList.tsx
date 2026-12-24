import { Pencil, Plus, Trash2, X } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import type { CatalogProductAttribute, CatalogVariant } from "@/api/catalog/products"
import type { Product } from "@/shared/dashboard/dashboard.types"
import { NO_STOCK, type VariantStock } from "./productStock"
import { StockBadge } from "./StockBadge"

const displayVariantName = (variant: CatalogVariant) => {
  const attributeSummary = variant.attributes.map((attribute) => attribute.value).join(" / ")
  const generatedSuffix = attributeSummary ? ` (${attributeSummary})` : ""

  return generatedSuffix && variant.name.endsWith(generatedSuffix)
    ? variant.name.slice(0, -generatedSuffix.length)
    : variant.name
}

const statusLabel = (status: CatalogVariant["status"]) => (
  status === "ACTIVE" ? "Đang bán" : status === "INACTIVE" ? "Ngừng kinh doanh" : "Đã lưu trữ"
)

const trimTrailingWeightZeros = (weight: string) => weight.includes(".")
  ? weight.replace(/0+$/, "").replace(/\.$/, "")
  : weight

const displayWeight = (weight: string | null) => weight ? trimTrailingWeightZeros(weight) : "—"

type VariantDraft = {
  name: string
  skuCode: string
  barcode: string
  basePrice: string
  weight: string
  imageUrl: string
  attributeValues: Record<string, string>
  status: CatalogVariant["status"]
}

const toDraft = (variant: CatalogVariant): VariantDraft => ({
  name: variant.name,
  skuCode: variant.skuCode,
  barcode: variant.barcode ?? "",
  basePrice: String(variant.basePrice),
  weight: variant.weight ? trimTrailingWeightZeros(variant.weight) : "",
  imageUrl: variant.imageUrl ?? "",
  attributeValues: Object.fromEntries(variant.attributes.map((attribute) => [attribute.attributeId, attribute.attributeValueId])),
  status: variant.status
})

export function ProductVariantList({
  product,
  variants,
  variantStock,
  attributes,
  onClose,
  onAddVariant,
  onUpdateVariant,
  onDeleteVariant,
  embedded = false
}: {
  product: Product
  variants: CatalogVariant[] | null
  /** null: the stock is unknown */
  variantStock: Map<string, VariantStock> | null
  attributes: CatalogProductAttribute[]
  onClose: () => void
  onAddVariant: () => void
  onUpdateVariant: (variant: CatalogVariant, input: Omit<VariantDraft, "basePrice"> & { basePrice: number }) => Promise<void>
  onDeleteVariant: (variant: CatalogVariant) => Promise<void>
  embedded?: boolean
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<VariantDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState("")

  const openEditor = (variant: CatalogVariant) => {
    setEditingId(variant.id)
    setDraft(toDraft(variant))
    setActionError("")
  }

  const saveVariant = async (event: FormEvent<HTMLFormElement>, variant: CatalogVariant) => {
    event.preventDefault()
    if (!draft) return
    const basePrice = Number(draft.basePrice)
    if (!draft.name.trim() || !draft.skuCode.trim()) {
      setActionError("Vui lòng nhập tên và SKU.")
      return
    }
    if (!Number.isInteger(basePrice) || basePrice < 0) {
      setActionError("Giá bán phải là số nguyên không âm.")
      return
    }
    setSaving(true)
    setActionError("")
    try {
      await onUpdateVariant(variant, { ...draft, basePrice })
      setEditingId(null)
      setDraft(null)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Không thể cập nhật biến thể.")
    } finally {
      setSaving(false)
    }
  }

  const removeVariant = async (variant: CatalogVariant) => {
    if (!window.confirm(`Xóa biến thể ${variant.skuCode}?`)) return
    setSaving(true)
    setActionError("")
    try {
      await onDeleteVariant(variant)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Không thể xóa biến thể.")
    } finally {
      setSaving(false)
    }
  }
  const content = (
      <section className={embedded ? "mt-2 w-full rounded-xl border border-slate-200 bg-white" : "my-4 w-full max-w-3xl rounded-xl bg-white shadow-2xl"}>
        <header className="flex items-start justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <h2 id="product-variants-title" className="text-sm font-semibold text-[#163d36]">Biến thể của {product.name}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{variants === null ? "Đang tải..." : `${variants.length} biến thể`}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={onAddVariant} className="gap-1.5 bg-[#16866f] text-white hover:bg-[#0f705d]"><Plus size={15} />Thêm biến thể</Button>
            {!embedded && <button type="button" onClick={onClose} aria-label="Đóng" className="text-slate-400 hover:text-slate-700"><X size={20} /></button>}
          </div>
        </header>
        {actionError && editingId === null && <p className="mx-6 mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{actionError}</p>}
        <div className={embedded ? "p-3" : "max-h-[60vh] overflow-y-auto p-6"}>
          {variants === null ? <p className="py-8 text-center text-sm text-slate-500">Đang tải danh sách biến thể...</p> : variants.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Sản phẩm chưa có biến thể.</p> : (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {variants.map((variant) => (
                <div key={variant.id} data-testid={`variant-${variant.skuCode}`} className="px-4 py-2.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_130px_90px_120px_72px] items-center gap-3 text-sm">
                    <div className="flex min-w-0 items-center gap-3">
                      {(variant.imageUrl || product.imageUrls?.[0]) && (
                        <img
                          src={variant.imageUrl || product.imageUrls?.[0]}
                          alt={displayVariantName(variant)}
                          className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 font-medium text-[#163d36]">
                          {variant.attributes.length > 0
                            ? variant.attributes.map((attribute) => `${attribute.attributeName}: ${attribute.value}`).join(" · ")
                            : displayVariantName(variant)}
                          {variant.isDefault && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Mặc định</span>}
                          {variant.status !== "ACTIVE" && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{statusLabel(variant.status)}</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          SKU: {variant.skuCode}
                          {variant.barcode && ` · Mã vạch: ${variant.barcode}`}
                          {variant.weight && ` · ${displayWeight(variant.weight)} kg`}
                        </p>
                      </div>
                    </div>
                    <span className="text-right tabular-nums text-slate-700">{variant.basePrice.toLocaleString("vi-VN")} ₫</span>
                    <span className="text-right font-semibold tabular-nums text-[#163d36]">{variantStock ? (variantStock.get(variant.id) ?? NO_STOCK).available.toLocaleString("vi-VN") : "—"}</span>
                    <span>{variantStock && <StockBadge stock={variantStock.get(variant.id) ?? NO_STOCK} />}</span>
                    <div className="flex items-center justify-end gap-1">
                      <Button type="button" variant="ghost" size="icon" title="Sửa biến thể" aria-label={`Sửa biến thể ${variant.skuCode}`} disabled={saving} onClick={() => openEditor(variant)} className="h-8 w-8 text-slate-500 hover:bg-[#e6f5ee] hover:text-[#16866f]"><Pencil size={15} /></Button>
                      <Button type="button" variant="ghost" size="icon" title="Xóa biến thể" aria-label={`Xóa biến thể ${variant.skuCode}`} disabled={saving} onClick={() => void removeVariant(variant)} className="h-8 w-8 text-slate-400 hover:bg-red-50 hover:text-red-700"><Trash2 size={15} /></Button>
                    </div>
                  </div>
                  {editingId === variant.id && draft && <form onSubmit={(event) => void saveVariant(event, variant)} className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-[#163d36]/35 p-4 pt-[6vh] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Sửa biến thể ${variant.skuCode}`}>
                    <div className="grid w-full max-w-2xl gap-3 rounded-2xl border border-slate-200 bg-[#f6fbf9] p-5 shadow-2xl md:grid-cols-2">
                    <div className="flex items-start justify-between border-b border-slate-200 pb-4 md:col-span-2">
                      <div>
                        <h3 className="text-lg font-semibold text-[#163d36]">Sửa biến thể</h3>
                        <p className="mt-1 text-xs text-slate-500">{product.name} · SKU {variant.skuCode}</p>
                      </div>
                      <button type="button" aria-label="Đóng cửa sổ sửa biến thể" disabled={saving} onClick={() => { setEditingId(null); setDraft(null); setActionError("") }} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={20} /></button>
                    </div>
                    <label className="text-xs font-medium text-slate-600">Tên biến thể<input required className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#16866f]" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
                    <label className="text-xs font-medium text-slate-600">SKU<input required className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#16866f]" value={draft.skuCode} onChange={(event) => setDraft({ ...draft, skuCode: event.target.value })} /></label>
                    <label className="text-xs font-medium text-slate-600">Mã vạch<input className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#16866f]" value={draft.barcode} onChange={(event) => setDraft({ ...draft, barcode: event.target.value })} /></label>
                    <label className="text-xs font-medium text-slate-600">Giá bán (VND)<input required min="0" step="1" type="number" className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#16866f]" value={draft.basePrice} onChange={(event) => setDraft({ ...draft, basePrice: event.target.value })} /></label>
                    <label className="text-xs font-medium text-slate-600">Khối lượng (kg)<input className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#16866f]" value={draft.weight} onChange={(event) => setDraft({ ...draft, weight: event.target.value })} /></label>
                    <label className="text-xs font-medium text-slate-600">URL ảnh<input type="url" className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#16866f]" value={draft.imageUrl} onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} /></label>
                    <label className="text-xs font-medium text-slate-600">Trạng thái<select className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-[#16866f]" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as CatalogVariant["status"] })}><option value="ACTIVE">Đang bán</option><option value="INACTIVE">Ngừng kinh doanh</option><option value="ARCHIVED">Đã lưu trữ</option></select></label>
                    <div className="rounded-lg border border-slate-200 bg-white p-3 md:col-span-2">
                      <p className="text-xs font-semibold text-slate-700">Thuộc tính biến thể</p>
                      <p className="mt-1 text-xs text-slate-400">API hiện tại chưa hỗ trợ đổi tổ hợp thuộc tính sau khi tạo biến thể.</p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {attributes.map((attribute) => <label key={attribute.id} className="text-xs font-medium text-slate-600">{attribute.name}<select disabled className="mt-1 h-9 w-full cursor-not-allowed rounded-md border border-slate-200 bg-slate-100 px-2.5 text-sm text-slate-500" value={draft.attributeValues[attribute.id] ?? ""}><option value="">Không chọn</option>{attribute.values.map((value) => <option key={value.id} value={value.id}>{value.value}</option>)}</select></label>)}
                        {attributes.length === 0 && <p className="text-xs text-slate-500 sm:col-span-2">Sản phẩm chưa có thuộc tính.</p>}
                      </div>
                    </div>
                    {actionError && <p className="text-sm text-red-600 md:col-span-2">{actionError}</p>}
                    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 md:col-span-2"><Button type="button" variant="outline" disabled={saving} onClick={() => { setEditingId(null); setDraft(null); setActionError("") }}>Hủy</Button><Button type="submit" disabled={saving} className="bg-[#16866f] text-white hover:bg-[#0f705d]">{saving ? "Đang lưu..." : "Lưu thay đổi"}</Button></div>
                    </div>
                  </form>}
                </div>
              ))}
            </div>
          )}
        </div>
        {!embedded && <div className="flex justify-end border-t border-slate-100 px-6 py-4"><Button type="button" variant="outline" onClick={onClose}>Đóng</Button></div>}
      </section>
  )

  if (embedded) return content

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[#163d36]/30 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="product-variants-title">
      {content}
    </div>
  )
}
