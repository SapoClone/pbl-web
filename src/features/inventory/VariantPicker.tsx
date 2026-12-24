import { useEffect, useRef, useState } from "react"
import { useQueries } from "@tanstack/react-query"
import { Search, Trash2 } from "lucide-react"
import type { CatalogVariant } from "@/api/catalog/variants"
import { listWarehouseStocks } from "@/api/inventory/stock"

export type VariantEntry = { qty: string; cost: string }
export type PickerValue = { productIds: string[]; entries: Record<string, VariantEntry> }
export const emptyPickerValue: PickerValue = { productIds: [], entries: {} }

export const variantText = (item: CatalogVariant) =>
  `${item.name}${item.label ? ` - ${item.label}` : ""} (${item.skuCode})`

/** Variants of the chosen products that have something typed in; untouched ones are not sent. */
export const pickerRows = (value: PickerValue, variants: CatalogVariant[]) =>
  value.productIds
    .flatMap((productId) => variants.filter((item) => item.productId === productId))
    .flatMap((variant) => {
      const entry = value.entries[variant.variantId]
      return entry && (entry.qty || entry.cost) ? [{ variant, ...entry }] : []
    })

const lower = (text: string) => text.toLocaleLowerCase("vi")
const numberClass =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-right text-sm text-slate-700 outline-none focus:border-[#16866f] focus:ring-4 focus:ring-[#16866f]/10 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"

type Option = { productId: string; variants: CatalogVariant[]; match?: CatalogVariant }

export function VariantPicker({
  variants,
  variantsStatus,
  warehouseId,
  value,
  onChange,
  costLabel
}: {
  variants: CatalogVariant[]
  variantsStatus?: "pending" | "error" | "success"
  warehouseId: string
  value: PickerValue
  onChange: (value: PickerValue) => void
  costLabel: string
}) {
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [focusId, setFocusId] = useState("")
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})

  const products = new Map<string, CatalogVariant[]>()
  for (const item of variants) products.set(item.productId, [...(products.get(item.productId) ?? []), item])

  const keyword = lower(query.trim())
  const exact = keyword
    ? variants.filter((item) => lower(item.skuCode) === keyword || lower(item.barcode ?? "") === keyword)
    : []
  const toOption = (match: CatalogVariant): Option => ({ productId: match.productId, variants: products.get(match.productId)!, match })
  const options: Option[] = exact.length
    ? exact.map(toOption)
    : [...products].flatMap(([productId, rows]): Option[] =>
        !keyword || lower(rows[0].name).includes(keyword)
          ? [{ productId, variants: rows }]
          : rows
              .filter((item) => lower(`${item.name} ${item.label ?? ""} ${item.skuCode} ${item.barcode ?? ""}`).includes(keyword))
              .map(toOption)
      )

  const choose = (option: Option) => {
    if (!value.productIds.includes(option.productId))
      onChange({ ...value, productIds: [...value.productIds, option.productId] })
    setFocusId((option.match ?? option.variants[0]).variantId)
    setQuery("")
    setOpen(false)
  }

  useEffect(() => {
    if (!focusId) return
    inputs.current[focusId]?.focus()
    setFocusId("")
  }, [focusId])

  const selected = value.productIds.filter((id) => products.has(id))
  const stockIds = selected.flatMap((id) => products.get(id)!.map((item) => item.variantId))
  const stockQueries = useQueries({
    queries: stockIds.map((variantId) => ({
      queryKey: ["inventory-stock", "variant", warehouseId, variantId],
      queryFn: () => listWarehouseStocks(warehouseId, { skuId: variantId }),
      enabled: Boolean(warehouseId)
    }))
  })
  const stockText = (variantId: string) => {
    if (!warehouseId) return "—"
    const stock = stockQueries[stockIds.indexOf(variantId)]
    if (stock.isError) return <span className="text-red-600">Lỗi tải</span>
    if (!stock.data) return "…"
    // no balance row means the warehouse never held this variant
    return Number(stock.data.data[0]?.onHandQty ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 3 })
  }

  const setEntry = (variantId: string, field: keyof VariantEntry, text: string) =>
    onChange({
      ...value,
      entries: { ...value.entries, [variantId]: { ...(value.entries[variantId] ?? { qty: "", cost: "" }), [field]: text } }
    })

  const remove = (productId: string) => {
    const entries = { ...value.entries }
    for (const item of products.get(productId) ?? []) delete entries[item.variantId]
    onChange({ productIds: value.productIds.filter((id) => id !== productId), entries })
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
      <div className="relative" onBlur={() => setOpen(false)}>
        <Search aria-hidden="true" size={15} className="absolute inset-y-0 left-3 my-auto text-slate-400" />
        <input
          role="combobox"
          aria-label="Tìm sản phẩm"
          aria-expanded={open}
          aria-controls="variant-picker-options"
          aria-autocomplete="list"
          autoComplete="off"
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm font-normal text-slate-700 outline-none transition focus:border-[#16866f] focus:ring-4 focus:ring-[#16866f]/10"
          placeholder="Thêm sản phẩm: tên, SKU hoặc mã vạch"
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false)
            if (event.key !== "Enter") return
            event.preventDefault() // a barcode scanner ends with Enter: add the product, never submit the form
            if (open && (exact.length || options.length === 1)) choose(options[0])
          }}
        />
        {open && (
          <div
            id="variant-picker-options"
            role="listbox"
            aria-label="Kết quả sản phẩm"
            className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
          >
            {options.map((option) => (
              <button
                key={option.match?.variantId ?? option.productId}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50"
              >
                <span className="font-medium text-[#163d36]">
                  {option.variants[0].name}
                  {option.match?.label ? ` - ${option.match.label}` : ""}
                </span>
                <small className="mt-0.5 block text-xs font-normal text-slate-500">
                  {option.match || option.variants.length === 1
                    ? `SKU: ${(option.match ?? option.variants[0]).skuCode}`
                    : `${option.variants.length} phân loại: ${option.variants.map((item) => item.label ?? item.skuCode).join(", ")}`}
                </small>
              </button>
            ))}
            {!options.length && (
              <p className={`px-3 py-4 text-center text-sm font-normal ${variantsStatus === "error" ? "text-red-600" : "text-slate-500"}`}>
                {variantsStatus === "error"
                  ? "Không tải được danh sách sản phẩm. Hãy tải lại trang."
                  : variantsStatus === "pending"
                    ? "Đang tải sản phẩm..."
                    : "Không tìm thấy sản phẩm phù hợp."}
              </p>
            )}
          </div>
        )}
      </div>

      {selected.map((productId) => {
        const rows = products.get(productId)!
        return (
          <div key={productId} role="group" aria-label={rows[0].name} className="overflow-hidden rounded-lg border border-slate-200/80 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2">
              <p className="min-w-0 text-sm font-semibold text-[#163d36]">
                {rows[0].name}
                <span className="ml-2 whitespace-nowrap text-xs font-normal text-slate-500">{rows.length} phân loại</span>
              </p>
              <button
                type="button"
                aria-label={`Bỏ sản phẩm ${rows[0].name}`}
                title="Bỏ sản phẩm"
                onClick={() => remove(productId)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 transition hover:bg-red-100"
              >
                <Trash2 size={15} />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Phân loại</th>
                    <th className="px-2 py-1.5 font-medium">SKU</th>
                    <th className="px-2 py-1.5 text-right font-medium">Tồn kho</th>
                    <th className="w-24 px-2 py-1.5 text-right font-medium">Số lượng</th>
                    <th className="w-32 px-3 py-1.5 text-right font-medium">{costLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => (
                    <tr key={item.variantId} className="border-t border-slate-100">
                      <td className="px-3 py-1.5 text-sm font-medium text-slate-700">{item.label ?? "Mặc định"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5">{item.skuCode}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{stockText(item.variantId)}</td>
                      <td className="px-2 py-1.5">
                        <input
                          ref={(element) => { inputs.current[item.variantId] = element }}
                          aria-label={`Số lượng ${item.skuCode}`}
                          className={numberClass}
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={value.entries[item.variantId]?.qty ?? ""}
                          onChange={(event) => setEntry(item.variantId, "qty", event.target.value)}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          aria-label={`${costLabel.replace(/ \(₫\).*$/, "")} ${item.skuCode}`}
                          className={numberClass}
                          type="number"
                          min="0"
                          step="1"
                          value={value.entries[item.variantId]?.cost ?? ""}
                          onChange={(event) => setEntry(item.variantId, "cost", event.target.value)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </div>
  )
}
