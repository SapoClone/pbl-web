import { Fragment, useMemo, useState, type ReactNode } from "react"
import { ChevronDown, ChevronRight, ImageOff, PackageX, Pencil, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeleton } from "@/components/ui/table-skeleton"
import type { Product } from "@/shared/dashboard/dashboard.types"
import { StockBadge } from "./StockBadge"

const PAGE_SIZE = 20

const money = (value: number) => value.toLocaleString("vi-VN")

const priceLabel = (product: Product) => {
  const [min, max] = product.priceRange ?? [product.retailPrice, product.retailPrice]
  if (min === undefined || max === undefined) return "—"
  return min === max ? `${money(min)} ₫` : `${money(min)} – ${money(max)} ₫`
}

type StockFilter = "all" | "out" | "low" | "ok"

const STOCK_FILTERS: Array<{ value: StockFilter; label: string; dot?: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "out", label: "Hết hàng", dot: "bg-[#d64a3f]" },
  { value: "low", label: "Cần nhập thêm", dot: "bg-[#e0a030]" },
  { value: "ok", label: "Còn hàng", dot: "bg-[#1f9d6b]" }
]

/** On sale before not on sale, then out, low, fine, unknown; the smallest quantity first. */
const LEVEL_ORDER = { out: 0, low: 1, ok: 2 }
const byAttention = (a: Product, b: Product) => {
  const rank = (product: Product) => [
    product.state === "Đang bán" ? 0 : 1,
    product.stockInfo ? LEVEL_ORDER[product.stockInfo.level] : 3,
    product.stockInfo?.available ?? 0
  ]
  const [left, right] = [rank(a), rank(b)]
  const index = left.findIndex((value, i) => value !== right[i])
  return index === -1 ? a.name.localeCompare(b.name, "vi") : left[index] - right[index]
}

function ProductThumbnail({ product }: { product: Product }) {
  const [failed, setFailed] = useState(false)
  const imageUrl = product.imageUrls?.[0] ?? product.images?.[0]?.url

  if (!imageUrl || failed) {
    return (
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#e6f5ee] text-[#16866f]"
        title={
          failed ? "Không thể tải ảnh sản phẩm" : "Sản phẩm chưa có ảnh"
        }
      >
        {failed ? (
          <ImageOff size={16} aria-hidden="true" />
        ) : (
          <span className="text-xs font-semibold">
            {product.name.slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>
    )
  }

  return (
    <img
      src={imageUrl}
      alt={`Ảnh bìa của ${product.name}`}
      onError={() => setFailed(true)}
      className="shadow-xs h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
    />
  )
}

export function ProductsTable({
  products,
  loading = false,
  stockFailed = false,
  onRetryStock,
  onEdit,
  onOpenVariants,
  renderVariants,
  onDelete
}: {
  products: Product[]
  loading?: boolean
  stockFailed?: boolean
  onRetryStock?: () => void
  onEdit?: (product: Product) => void
  onOpenVariants?: (product: Product) => void
  renderVariants?: (product: Product) => ReactNode
  onDelete?: (product: Product) => Promise<void>
}) {
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [comboFilter, setComboFilter] = useState("all")
  const [channelFilter, setChannelFilter] = useState("all")
  const [stockFilter, setStockFilter] = useState<StockFilter>("all")
  const [sort, setSort] = useState("attention")
  const [page, setPage] = useState(1)
  const [openIds, setOpenIds] = useState<string[]>([])
  const [deletingId, setDeletingId] = useState<string | null>(null)

  /** Every filter but the stock one: the stock buttons count these rows. */
  const matching = useMemo(
    () =>
      products.filter((product) => {
        const text = `${product.name} ${product.sku} ${(product.skuCodes ?? []).join(" ")} ${(product.barcodes ?? []).join(" ")} ${product.brand ?? ""} ${product.category}`
        return (
          text.toLowerCase().includes(query.trim().toLowerCase()) &&
          (statusFilter === "all" || product.state === statusFilter) &&
          (comboFilter === "all" || (comboFilter === "combo") === Boolean(product.isCombo)) &&
          (channelFilter === "all" ||
            (channelFilter === "LAZADA" ? product.lazadaSkuCount ?? 0 : product.wooSkuCount ?? 0) > 0)
        )
      }),
    [channelFilter, comboFilter, products, query, statusFilter]
  )

  const rows = useMemo(
    () =>
      matching
        .filter((product) => stockFilter === "all" || product.stockInfo?.level === stockFilter)
        .sort(sort === "name" ? (a, b) => a.name.localeCompare(b.name, "vi") : byAttention),
    [matching, sort, stockFilter]
  )

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visible = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const filtering =
    query !== "" || [statusFilter, comboFilter, channelFilter, stockFilter].some((value) => value !== "all")

  /** A changed filter starts again at the first page. */
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setPage(1)
  }

  const clearFilters = () => {
    setQuery("")
    setStatusFilter("all")
    setComboFilter("all")
    setChannelFilter("all")
    setStockFilter("all")
    setPage(1)
  }

  const toggleVariants = (product: Product) => {
    const id = product.id!
    if (!openIds.includes(id)) onOpenVariants?.(product)
    setOpenIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  const handleDelete = async (product: Product) => {
    if (
      !product.id ||
      !onDelete ||
      !window.confirm(`Xóa sản phẩm ${product.name}? Các biến thể liên quan cũng sẽ được lưu trữ.`)
    )
      return
    setDeletingId(product.id)
    try {
      await onDelete(product)
    } finally {
      setDeletingId(null)
    }
  }

  const select = (label: string, text: string, value: string, set: (value: string) => void, options: Array<[string, string]>) => (
    <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500">
      <span className="whitespace-nowrap">{text}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => change(set)(event.target.value)}
        className="bg-transparent font-medium text-slate-700 outline-none"
      >
        {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  )

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)]">
      <div className="space-y-3 border-b border-slate-100 p-4">
        <div role="group" aria-label="Lọc theo tồn kho" className="flex flex-wrap gap-2">
          {STOCK_FILTERS.map(({ value, label, dot }) => {
            const active = stockFilter === value
            const count = value === "all" ? matching.length : matching.filter((product) => product.stockInfo?.level === value).length
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => change(setStockFilter)(value)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16866f] ${
                  active ? "border-[#163d36] bg-[#163d36] text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {dot && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />}
                {label}
                <span className="tabular-nums">{loading || (stockFailed && value !== "all") ? "–" : count}</span>
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[260px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs transition focus-within:border-[#16866f]">
            <Search size={15} className="text-slate-400" />
            <input
              value={query}
              onChange={(event) => change(setQuery)(event.target.value)}
              placeholder="Tìm tên sản phẩm, mã SKU..."
              className="w-full bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-500"
            />
          </div>
          {select("Lọc theo kênh bán", "Kênh", channelFilter, setChannelFilter, [["all", "Tất cả"], ["LAZADA", "Lazada"], ["WOOCOMMERCE", "WooCommerce"]])}
          {select("Lọc theo loại sản phẩm", "Loại SP", comboFilter, setComboFilter, [["all", "Tất cả"], ["single", "SP đơn lẻ"], ["combo", "Gói Combo"]])}
          {select("Lọc theo trạng thái sản phẩm", "Trạng thái", statusFilter, setStatusFilter, ["all", "Đang bán", "Lưu nháp", "Ngừng kinh doanh", "Đã lưu trữ"].map((value) => [value, value === "all" ? "Tất cả" : value]))}
          {select("Sắp xếp sản phẩm", "Sắp xếp", sort, setSort, [["attention", "Cần chú ý trước"], ["name", "Tên A–Z"]])}
        </div>
        {stockFailed && !loading && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            Không tải được tồn kho, nên chưa biết sản phẩm nào còn hay hết.
            <Button type="button" variant="outline" size="sm" onClick={onRetryStock}>Thử lại</Button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="bg-[#fbfcfc] text-xs text-slate-500">
            <tr>
              <th className="w-12 py-3 pl-4"><span className="sr-only">Biến thể</span></th>
              <th className="px-3 py-3 font-semibold">Sản phẩm</th>
              <th className="px-3 py-3 font-semibold">Danh mục / Thương hiệu</th>
              <th className="px-3 py-3 text-right font-semibold">Giá bán</th>
              <th className="px-3 py-3 text-right font-semibold" title="Tồn trừ phần đang giữ cho đơn, cộng mọi chi nhánh bạn được xem">Có thể bán</th>
              <th className="px-3 py-3 font-semibold">Tình trạng</th>
              <th className="w-24 px-3 py-3"><span className="sr-only">Thao tác</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((product) => {
              const open = Boolean(product.id && openIds.includes(product.id))
              const count = product.variantCount ?? 0
              return (
                <Fragment key={product.id ?? product.sku}>
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 pl-4">
                      {product.id && renderVariants && (
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-label={`${open ? "Ẩn" : "Xem"} biến thể của ${product.name}`}
                          onClick={() => toggleVariants(product)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16866f]"
                        >
                          {open ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <ProductThumbnail product={product} />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5">
                            <b data-testid="product-name" className="font-semibold text-[#163d36]">{product.name}</b>
                            {product.isCombo && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">Combo</span>}
                            {product.state !== "Đang bán" && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{product.state}</span>}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {count > 1 ? `${count} biến thể` : product.sku ? `SKU: ${product.sku}` : "Chưa có biến thể"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="block text-slate-700">{product.category}</span>
                      {product.brand && <span className="text-xs text-slate-500">{product.brand}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-700">{priceLabel(product)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      {product.stockInfo ? (
                        <>
                          <b className="text-base font-bold tabular-nums text-[#163d36]">{money(product.stockInfo.available)}</b>
                          <span className="ml-1 text-xs text-slate-500">{product.unit ?? ""}</span>
                        </>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-3">
                      {product.stockInfo ? (
                        <StockBadge stock={product.stockInfo} />
                      ) : (
                        <span className="text-xs text-slate-500">
                          {product.isCombo ? "Theo thành phần" : stockFailed ? "Chưa rõ" : "—"}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Chỉnh sửa ${product.name}`}
                        title="Chỉnh sửa sản phẩm"
                        onClick={() => onEdit?.(product)}
                        className="h-8 w-8 text-slate-500 hover:bg-[#e6f5ee] hover:text-[#16866f]"
                      >
                        <Pencil size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Xóa ${product.name}`}
                        title="Xóa sản phẩm"
                        disabled={deletingId === product.id}
                        onClick={() => void handleDelete(product)}
                        className="h-8 w-8 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 size={16} />
                      </Button>
                    </td>
                  </tr>
                  {open && renderVariants && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={7} className="px-4 pb-4 pt-1">{renderVariants(product)}</td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
        {loading && (
          <div className="p-6">
            <TableSkeleton rows={5} cols={6} />
          </div>
        )}
        {!loading && rows.length === 0 && (
          <EmptyState
            icon={PackageX}
            title="Không tìm thấy sản phẩm"
            description="Không có sản phẩm nào khớp với bộ lọc hiện tại. Thử đổi từ khóa hoặc xóa bộ lọc."
            actionLabel={filtering ? "Xóa tất cả bộ lọc" : undefined}
            onAction={filtering ? clearFilters : undefined}
          />
        )}
      </div>

      {rows.length > 0 && (
        <nav aria-label="Phân trang sản phẩm" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
          <span>
            {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, rows.length)} trong {rows.length} sản phẩm · Tồn cộng mọi chi nhánh bạn được xem
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Trang trước</Button>
              <span>Trang {currentPage} / {totalPages}</span>
              <Button type="button" variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Trang sau</Button>
            </div>
          )}
        </nav>
      )}
    </section>
  )
}
