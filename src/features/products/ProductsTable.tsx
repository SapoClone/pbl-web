import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react"
import { ImageOff, PackageX, Pencil, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CopyCodeBadge } from "@/components/ui/micro-ux"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeleton } from "@/components/ui/table-skeleton"
import { products as defaultProducts } from "@/shared/dashboard/dashboard.mock"
import type { Product } from "@/shared/dashboard/dashboard.types"

const PRODUCTS_PER_PAGE = 5

const formatPrice = (value?: number, fallback = "—") =>
  value === undefined ? fallback : `${value.toLocaleString("vi-VN")} ₫`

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
  section,
  products,
  loading = false,
  onEdit,
  renderVariants,
  onDelete
}: {
  section: "products" | "inventory"
  products?: Product[]
  loading?: boolean
  onEdit?: (product: Product) => void
  renderVariants?: (product: Product) => ReactNode
  onDelete?: (product: Product) => Promise<void>
}) {
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [comboFilter, setComboFilter] = useState<"all" | "single" | "combo">(
    "all"
  )
  const [channelFilter, setChannelFilter] = useState<"all" | "lazada" | "shopee">(
    "all"
  )
  const [page, setPage] = useState(1)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const rows = products ?? defaultProducts

  const filtered = useMemo(
    () =>
      rows.filter((product) => {
        const matchesQuery =
          `${product.name} ${product.sku ?? ""} ${(product.skuCodes ?? []).join(" ")} ${(product.barcodes ?? []).join(" ")} ${product.brand ?? ""} ${product.category}`
            .toLowerCase()
            .includes(query.toLowerCase())
        const matchesStatus =
          statusFilter === "all" || product.state === statusFilter
        const matchesCombo =
          comboFilter === "all" ||
          (comboFilter === "combo" && Boolean(product.isCombo)) ||
          (comboFilter === "single" && !product.isCombo)
        const matchesChannel =
          channelFilter === "all" ||
          (channelFilter === "lazada" && (product.lazadaSkuCount ?? 0) > 0) ||
          (channelFilter === "shopee" && (product.shopeeSkuCount ?? 0) > 0)
        return matchesQuery && matchesStatus && matchesCombo && matchesChannel
      }),
    [channelFilter, comboFilter, query, rows, statusFilter]
  )
  const pageCount = Math.max(1, Math.ceil(filtered.length / PRODUCTS_PER_PAGE))
  const currentPage = Math.min(page, pageCount)
  const pagedProducts = useMemo(
    () => filtered.slice((currentPage - 1) * PRODUCTS_PER_PAGE, currentPage * PRODUCTS_PER_PAGE),
    [currentPage, filtered]
  )

  useEffect(() => {
    setPage(1)
  }, [channelFilter, comboFilter, query, statusFilter])

  const handleDelete = async (product: Product) => {
    if (
      !product.id ||
      !onDelete ||
      !window.confirm(
        `Xóa sản phẩm ${product.name}? Các biến thể liên quan cũng sẽ được lưu trữ.`
      )
    )
      return
    setDeletingId(product.id)
    try {
      await onDelete(product)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)] backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-500 transition focus-within:border-[#16866f] focus-within:bg-white">
          <Search size={15} className="text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm tên sản phẩm, mã SKU..."
            className="w-60 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {section === "products" && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-1 text-xs">
              <button
                type="button"
                onClick={() => setChannelFilter("all")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  channelFilter === "all"
                    ? "bg-[#16866f] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Tất cả kênh
              </button>
              <button
                type="button"
                onClick={() => setChannelFilter("lazada")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  channelFilter === "lazada"
                    ? "bg-[#0f146d] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Đã đồng bộ Lazada
              </button>
              <button
                type="button"
                onClick={() => setChannelFilter("shopee")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  channelFilter === "shopee"
                    ? "bg-[#ee4d2d] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Đã đồng bộ Shopee
              </button>
            </div>
          )}
          {section === "products" && (
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500">
              <span className="whitespace-nowrap">Loại SP</span>
              <select
                aria-label="Lọc theo loại sản phẩm"
                value={comboFilter}
                onChange={(event) =>
                  setComboFilter(event.target.value as typeof comboFilter)
                }
                className="bg-transparent font-medium text-slate-700 outline-none"
              >
                <option value="all">Tất cả</option>
                <option value="single">SP đơn lẻ</option>
                <option value="combo">Gói Combo</option>
              </select>
            </label>
          )}
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500">
            <span className="whitespace-nowrap">Trạng thái</span>
            <select
              aria-label="Lọc theo trạng thái sản phẩm"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="bg-transparent font-medium text-slate-700 outline-none"
            >
              <option value="all">Tất cả</option>
              <option value="Đang bán">Đang bán</option>
              <option value="Lưu nháp">Lưu nháp</option>
              <option value="Ngừng kinh doanh">Ngừng kinh doanh</option>
              <option value="Đã lưu trữ">Đã lưu trữ</option>
            </select>
          </label>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1180px] text-left text-sm">
          <thead className="bg-[#fbfcfc] text-[10px] uppercase tracking-[0.12em] text-slate-400">
            <tr>
              {[
                "Sản phẩm",
                ...(section === "inventory"
                  ? ["Mã SKU", "Danh mục / Thương hiệu", "Giá bán (VND)", "Giá vốn", "Tồn kho"]
                  : ["Danh mục / Thương hiệu", "Đơn vị cơ sở", "Số biến thể"]),
                "Trạng thái",
                ""
              ].map((heading) => (
                <th key={heading} className="px-5 py-3 font-semibold">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pagedProducts.map((product) => (
              <Fragment key={product.id ?? product.sku}>
              <tr className="hover:bg-slate-50">
                {section === "inventory" ? <>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <ProductThumbnail product={product} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <b className="block max-w-[210px] truncate font-medium text-[#163d36]">
                          {product.name}
                        </b>
                        {product.isCombo && (
                          <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                            Combo
                          </span>
                        )}
                      </span>
                      <span className="block max-w-[230px] truncate text-xs text-slate-400">
                        {product.description || "Chưa có mô tả"}
                      </span>
                    </span>
                  </div>
                </td>
                <td className="px-5 py-4">
                  {product.sku ? (
                    <CopyCodeBadge code={product.sku} variant="mono" />
                  ) : (
                    <span className="font-mono text-xs font-semibold text-slate-400">—</span>
                  )}
                  <span className="mt-0.5 block text-xs text-slate-400">
                    {product.variantCount
                      ? `${product.variantCount} biến thể · ${product.unit || "Cái"}`
                      : `Đơn vị: ${product.unit || "Cái"}`}
                  </span>
                </td>
                <td className="px-5 py-4">
                  <span className="block text-slate-600">{product.category}</span>
                  <span className="text-xs text-slate-400">
                    {product.brand || "Chưa có thương hiệu"}
                  </span>
                </td>
                <td className="px-5 py-4 font-semibold text-slate-800">
                  {product.retailPrice === undefined
                    ? product.price
                    : formatPrice(product.retailPrice)}
                </td>
                    <td className="px-5 py-4 text-slate-400">
                      {formatPrice(product.costPrice)}
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-700">
                      {product.stock ?? 0}
                    </td>
                  </> : <>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <ProductThumbnail product={product} />
                        <span className="min-w-0">
                          <b className="block max-w-[210px] truncate font-medium text-[#163d36]">{product.name}</b>
                          <span className="block max-w-[230px] truncate text-xs text-slate-400">
                            {product.description || "Chưa có mô tả"}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="block text-slate-600">{product.category}</span>
                      <span className="text-xs text-slate-400">{product.brand || "Chưa có thương hiệu"}</span>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{product.unit || "Cái"}</td>
                    <td className="px-5 py-4 font-semibold text-slate-700">{product.variantCount ?? 0}</td>
                  </>}
                <td className="px-5 py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      product.state === "Đang bán"
                        ? "bg-[#e6f5ee] text-[#147853]"
                        : product.state === "Hết hàng"
                          ? "bg-[#ffe8e5] text-[#b23b32]"
                          : product.state === "Ngừng kinh doanh"
                            ? "bg-slate-100 text-slate-500"
                            : "bg-[#fff4df] text-[#a66a0b]"
                    }`}
                  >
                    {product.state}
                  </span>
                </td>
                <td className="px-5 py-4 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Chỉnh sửa ${product.name}`}
                    title="Chỉnh sửa sản phẩm"
                    onClick={() => onEdit?.(product)}
                    className="text-slate-400 hover:bg-[#e6f5ee] hover:text-[#16866f]"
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
                    className="text-red-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 size={16} />
                  </Button>
                </td>
              </tr>
              {section === "products" && renderVariants && (
                <tr className="bg-slate-50/70">
                  <td colSpan={6} className="px-5 pb-5 pt-0">
                    {renderVariants(product)}
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {loading && (
          <div className="p-6">
            <TableSkeleton rows={5} cols={6} />
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <EmptyState
            icon={PackageX}
            title="Không tìm thấy sản phẩm"
            description="Không có sản phẩm nào khớp với bộ lọc hiện tại. Thử đổi từ khóa hoặc xóa bộ lọc."
            actionLabel={
              query || statusFilter !== "all" || comboFilter !== "all" || channelFilter !== "all"
                ? "Xóa tất cả bộ lọc"
                : undefined
            }
            onAction={
              query || statusFilter !== "all" || comboFilter !== "all" || channelFilter !== "all"
                ? () => {
                    setQuery("")
                    setStatusFilter("all")
                    setComboFilter("all")
                    setChannelFilter("all")
                  }
                : undefined
            }
          />
        )}
      </div>
      {!loading && filtered.length > PRODUCTS_PER_PAGE && (
        <nav
          aria-label="Phân trang danh sách sản phẩm"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600"
        >
          <span>
            Trang <b className="text-[#163d36]">{currentPage}</b> / {pageCount} · {filtered.length} sản phẩm
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage >= pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              Trang sau
            </Button>
          </div>
        </nav>
      )}
    </section>
  )
}
