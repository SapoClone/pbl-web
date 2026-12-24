import { useRef, useState } from "react"
import { BookOpen, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Branch } from "@/api/platform/branches"
import type { InventoryWarehouse } from "@/api/inventory/warehouses"
import {
  buildConnectWooCommerceInput,
  connectWooCommerce,
  mapWooCommerceError,
  validateWooCommerceForm,
  type ChannelConnection,
  type WooCommerceFieldErrors
} from "@/api/integration"
import { emptyWarehouseNotice, warehousesOfBranch } from "./warehouseOptions"

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#16866f]"

export function WooCommerceGuide() {
  return (
    <div
      className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700"
      data-testid="woo-guide"
    >
      <h3 className="text-sm font-semibold text-[#163d36]">
        Hướng dẫn kết nối WooCommerce
      </h3>
      <section>
        <h4 className="font-semibold">1. Tạo khóa REST API</h4>
        <ol className="ml-4 list-decimal">
          <li>
            Trong trang quản trị WordPress, vào WooCommerce → Settings →
            Advanced → REST API.
          </li>
          <li>Bấm Add key và đặt mô tả (ví dụ: Sapo Clone).</li>
          <li>Chọn quyền Read/Write, rồi bấm Generate API key.</li>
          <li>
            Sao chép Consumer key (bắt đầu bằng ck_) và Consumer secret (bắt đầu
            bằng cs_). Consumer secret chỉ hiển thị một lần.
          </li>
        </ol>
      </section>
      <section>
        <h4 className="font-semibold">2. Yêu cầu của website</h4>
        <ul className="ml-4 list-disc">
          <li>Website dùng https và là địa chỉ công khai.</li>
          <li>
            Permalinks (Settings → Permalinks) không được để Plain; hãy chọn
            Post name hoặc kiểu khác.
          </li>
          <li>Tiền tệ cửa hàng là VND.</li>
        </ul>
      </section>
      <section>
        <h4 className="font-semibold">3. Webhook và đơn hàng</h4>
        <ul className="ml-4 list-disc">
          <li>
            Webhook được tạo tự động trên cửa hàng, bạn không cần cấu hình.
          </li>
          <li>
            Đơn hàng chỉ xuất hiện sau khi bạn ghép SKU (SKU mapping). Đơn chưa
            ghép SKU sẽ chờ ở trạng thái MAPPING_REQUIRED cho đến khi ghép xong.
          </li>
          <li>Khi ngắt kết nối, webhook trên cửa hàng cũng được xóa tự động.</li>
        </ul>
      </section>
      <section>
        <h4 className="font-semibold">4. Phạm vi đồng bộ</h4>
        <ul className="ml-4 list-disc">
          <li>Nhận đơn hàng về hệ thống qua webhook.</li>
          <li>
            Đẩy tồn kho lên sản phẩm WooCommerce và lấy danh sách sản phẩm để nối
            SKU (khóa REST cần quyền Read/Write).
          </li>
          <li>Giá bán và nội dung sản phẩm chưa được đẩy lên WooCommerce.</li>
        </ul>
      </section>
      <section>
        <h4 className="font-semibold">5. Xử lý sự cố</h4>
        <ul className="ml-4 list-disc">
          <li>Lỗi sai khóa: kiểm tra lại key/secret và quyền Read/Write.</li>
          <li>
            Không tìm thấy REST API: đổi Permalinks khỏi Plain, kiểm tra plugin
            bảo mật hoặc cấu hình tắt REST API.
          </li>
          <li>
            Lỗi tiền tệ: đổi sang VND trong WooCommerce → Settings → General.
          </li>
          <li>
            Lỗi địa chỉ: dùng https và tên miền công khai, không dùng
            localhost hoặc IP nội bộ.
          </li>
          <li>
            Đơn không hiện: kiểm tra SKU đã ghép chưa (đơn chờ ở
            MAPPING_REQUIRED).
          </li>
        </ul>
      </section>
    </div>
  )
}

// A stored Woo connection keeps the store's home URL as its external shop id
const siteUrlOf = (conn: ChannelConnection) =>
  /^https?:\/\//i.test(conn.externalShopId)
    ? conn.externalShopId
    : `https://${conn.externalShopId}`

export function WooCommerceConnectModal({
  branches,
  warehouses,
  warehousesLoading,
  warehousesError,
  isDemo,
  connection,
  onClose,
  onConnected
}: {
  branches: Branch[]
  warehouses: InventoryWarehouse[]
  warehousesLoading?: boolean
  warehousesError?: boolean
  isDemo?: boolean
  /** Set to change the key of (or reconnect) this store: site URL is fixed, only the key and secret are typed */
  connection?: ChannelConnection | null
  onClose: () => void
  onConnected: (conn: ChannelConnection) => void | Promise<void>
}) {
  const [siteUrl, setSiteUrl] = useState(
    connection ? siteUrlOf(connection) : ""
  )
  const [consumerKey, setConsumerKey] = useState("")
  const [shopName, setShopName] = useState(connection?.shopName ?? "")
  const [branchId, setBranchId] = useState(
    connection?.branchId ?? branches[0]?.id ?? ""
  )
  const defaultWarehouseId = (branch: string) => {
    const scoped = warehousesOfBranch(warehouses, branch)
    return (scoped.find((w) => w.isDefault) ?? scoped[0])?.id ?? ""
  }
  const [warehouseId, setWarehouseId] = useState(
    () => connection?.warehouseId ?? defaultWarehouseId(branchId)
  )
  const reconnecting = connection?.status === "DISCONNECTED"
  const title = !connection
    ? "Kết nối cửa hàng WooCommerce"
    : reconnecting
      ? "Kết nối lại cửa hàng WooCommerce"
      : "Cập nhật khóa REST API WooCommerce"
  const submitLabel = !connection
    ? "Kết nối"
    : reconnecting
      ? "Kết nối lại"
      : "Cập nhật key"
  const [fieldErrors, setFieldErrors] = useState<WooCommerceFieldErrors>({})
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  // The secret lives only in the DOM input; it is read on submit and cleared.
  const secretRef = useRef<HTMLInputElement>(null)

  const branchWarehouses = warehousesOfBranch(warehouses, branchId)
  const warehouseNotice = emptyWarehouseNotice(
    branchWarehouses,
    branchId,
    warehousesLoading,
    warehousesError
  )
  // a saved warehouse that is not offered (moved, deactivated) counts as not chosen
  const chosenWarehouseId = branchWarehouses.some((w) => w.id === warehouseId)
    ? warehouseId
    : ""

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError("")
    const values = {
      siteUrl,
      consumerKey,
      consumerSecret: secretRef.current?.value ?? "",
      shopName,
      branchId,
      warehouseId: chosenWarehouseId
    }
    const errors = validateWooCommerceForm(values)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return
    const input = buildConnectWooCommerceInput(values)
    setPending(true)
    try {
      const conn: ChannelConnection = isDemo
        ? {
            id: connection?.id ?? `demo-woo-${Date.now()}`,
            tenantId: "00000000-0000-4000-8000-000000000001",
            code: `CON-W${Date.now() % 100000}`,
            provider: "WOOCOMMERCE",
            connectionKey: "demo",
            externalShopId: new URL(input.siteUrl).host,
            shopName: input.shopName || new URL(input.siteUrl).host,
            branchId: input.branchId,
            warehouseId: input.warehouseId ?? null,
            status: "CONNECTED",
            safetyStockBuffer: 0,
            stockAllocationPercent: 100,
            lastSyncAt: null,
            lastOrderSyncAt: null,
            lastInventorySyncAt: null,
            lastErrorCode: null,
            lastErrorMessage: null,
            consecutiveFailures: 0,
            credentialSummary: {
              credentialVersion: 1,
              hasAccessToken: false,
              hasRefreshToken: false,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
              lastRefreshedAt: null
            },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        : await connectWooCommerce(input)
      if (secretRef.current) secretRef.current.value = ""
      await onConnected(conn)
    } catch (err) {
      setError(mapWooCommerceError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#163d36]/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="woo-connect-title"
    >
      <section className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2
              id="woo-connect-title"
              className="text-xl font-semibold text-[#163d36]"
            >
              {title}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Nhận đơn hàng từ website WooCommerce. Webhook được tạo tự động.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <label className="block text-xs font-semibold text-slate-700">
            Địa chỉ website (https)
            <input
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://shop.example.com"
              readOnly={Boolean(connection)}
              className={
                connection ? `${inputClass} bg-slate-50 text-slate-500` : inputClass
              }
              autoComplete="off"
            />
            {fieldErrors.siteUrl && (
              <span className="mt-1 block font-normal text-red-600">
                {fieldErrors.siteUrl}
              </span>
            )}
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Consumer key
            <input
              value={consumerKey}
              onChange={(e) => setConsumerKey(e.target.value)}
              placeholder="ck_..."
              className={inputClass}
              autoComplete="off"
            />
            {fieldErrors.consumerKey && (
              <span className="mt-1 block font-normal text-red-600">
                {fieldErrors.consumerKey}
              </span>
            )}
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Consumer secret
            <input
              ref={secretRef}
              type="password"
              placeholder="cs_..."
              className={inputClass}
              autoComplete="new-password"
            />
            {fieldErrors.consumerSecret && (
              <span className="mt-1 block font-normal text-red-600">
                {fieldErrors.consumerSecret}
              </span>
            )}
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700">
              Chi nhánh nhận đơn
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value)
                  setWarehouseId(defaultWarehouseId(e.target.value))
                }}
                className={inputClass}
              >
                <option value="">-- Chọn chi nhánh --</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {fieldErrors.branchId && (
                <span className="mt-1 block font-normal text-red-600">
                  {fieldErrors.branchId}
                </span>
              )}
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Kho xuất hàng
              <select
                value={chosenWarehouseId}
                onChange={(e) => {
                  setWarehouseId(e.target.value)
                  setFieldErrors((prev) => ({ ...prev, warehouseId: undefined }))
                }}
                className={inputClass}
              >
                <option value="">-- Chọn kho --</option>
                {branchWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              {warehouseNotice && (
                <span className="mt-1 block font-normal text-amber-700">
                  {warehouseNotice}
                </span>
              )}
              {fieldErrors.warehouseId && (
                <span className="mt-1 block font-normal text-red-600">
                  {fieldErrors.warehouseId}
                </span>
              )}
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Tên gian hàng (tùy chọn)
            <input
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className={inputClass}
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16866f]"
          >
            <BookOpen size={14} />
            {showGuide ? "Ẩn hướng dẫn" : "Xem hướng dẫn kết nối"}
          </button>
          {showGuide && <WooCommerceGuide />}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="bg-[#16866f] text-white hover:bg-[#0f705d]"
            >
              {pending ? "Đang kết nối..." : submitLabel}
            </Button>
          </div>
        </form>
      </section>
    </div>
  )
}
