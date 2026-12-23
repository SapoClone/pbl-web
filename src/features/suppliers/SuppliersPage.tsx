import { useEffect, useMemo, useState } from "react"
import axios from "axios"
import {
  Check,
  ClipboardList,
  Download,
  Clock3,
  PackageCheck,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Truck,
  WalletCards,
  X
} from "lucide-react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Skeleton } from "@/components/ui/skeleton"
import { TableSkeleton } from "@/components/ui/table-skeleton"
import { Button } from "@/components/ui/button"
import { listActiveVariants, type CatalogVariant } from "@/api/catalog/variants"
import { listWarehouses, type Warehouse } from "@/api/inventory/stock"
import { listBranches, type Branch } from "@/api/platform/branches"
import {
  approvePurchaseOrder,
  cancelPurchaseOrder,
  createPurchaseOrder,
  createSupplier,
  deleteSupplier,
  exportPurchaseOrders,
  getPurchaseOrder,
  getPurchaseOrderSummary,
  getSupplier,
  listPurchaseOrderDirectory,
  listSupplierDirectory,
  listSuppliers,
  receivePurchaseOrder,
  updateSupplier,
  type PurchaseOrder,
  type PurchaseOrderDirectoryItem,
  type PurchaseOrderSummary,
  type Supplier
} from "@/api/inventory/procurement"
import { DashboardHeader } from "@/shared/dashboard/DashboardHeader"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

const DEMO_SUPPLIERS: Supplier[] = [
  {
    id: "sup-01",
    code: "NCC-TANPHU",
    name: "Xưởng Dệt May & Thời Trang Tân Phú",
    phone: "02838491234",
    email: "contact@tanphutextile.vn",
    address: "128 Lũy Bán Bích, Tân Phú, TP. HCM",
    taxCode: "0312345678",
    note: "Nhà cung cấp áo thun compact & quần jeans chất lượng cao",
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "sup-02",
    code: "NCC-SGTECH",
    name: "Công Ty TNHH Phụ Kiện Công Nghệ Sài Gòn",
    phone: "0908881234",
    email: "sales@sgtech.com.vn",
    address: "45 Võ Văn Tần, Quận 3, TP. HCM",
    taxCode: "0318765432",
    note: "Đại lý phân phối bàn phím cơ, tai nghe chính hãng",
    status: "ACTIVE",
    createdAt: "2026-01-05T00:00:00Z",
    updatedAt: "2026-01-05T00:00:00Z"
  },
  {
    id: "sup-03",
    code: "NCC-ANKHANG",
    name: "Nhà Phân Phối Gia Dụng Thông Minh An Khang",
    phone: "0912334455",
    email: "ankhang@giadung.vn",
    address: "210 Lê Văn Lương, Nhà Bè, TP. HCM",
    taxCode: "0319988776",
    note: "Chuyên bình giữ nhiệt Inox 316 và phụ kiện nhà bếp",
    status: "ACTIVE",
    createdAt: "2026-02-01T00:00:00Z",
    updatedAt: "2026-02-01T00:00:00Z"
  }
]

const DEMO_PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    id: "po-01",
    code: "PO-2026-001",
    supplierId: "sup-01",
    warehouseId: "wh-tanbinh",
    status: "RECEIVED",
    totalAmount: 45000000,
    expectedDate: "2026-03-10",
    note: "Nhập lô áo thun hè đợt 1",
    approvedAt: "2026-03-02T10:00:00Z",
    createdAt: "2026-03-01T08:00:00Z",
    updatedAt: "2026-03-10T14:30:00Z",
    items: [
      { id: "line-01", lineNo: 1, skuId: "var-01", orderedQty: "200", receivedQty: "200", remainingQty: "0", unitCost: 150000, unitName: "Cái", conversionFactor: "1" }
    ]
  },
  {
    id: "po-02",
    code: "PO-2026-002",
    supplierId: "sup-02",
    warehouseId: "wh-tanbinh",
    status: "APPROVED",
    totalAmount: 82500000,
    expectedDate: "2026-03-25",
    note: "Bàn phím cơ & tai nghe ANC về kho",
    approvedAt: "2026-03-18T09:00:00Z",
    createdAt: "2026-03-17T14:00:00Z",
    updatedAt: "2026-03-18T09:00:00Z",
    items: [
      { id: "line-02", lineNo: 1, skuId: "var-03", orderedQty: "50", receivedQty: "0", remainingQty: "50", unitCost: 1100000, unitName: "Cái", conversionFactor: "1" },
      { id: "line-03", lineNo: 2, skuId: "var-04", orderedQty: "25", receivedQty: "0", remainingQty: "25", unitCost: 1100000, unitName: "Cái", conversionFactor: "1" }
    ]
  },
  {
    id: "po-03",
    code: "PO-2026-003",
    supplierId: "sup-03",
    warehouseId: "wh-q1",
    status: "DRAFT",
    totalAmount: 18200000,
    expectedDate: "2026-03-28",
    note: "Bổ sung cốc giữ nhiệt cho chi nhánh Q1",
    approvedAt: null,
    createdAt: "2026-03-20T11:00:00Z",
    updatedAt: "2026-03-20T11:00:00Z",
    items: [
      { id: "line-04", lineNo: 1, skuId: "var-05", orderedQty: "100", receivedQty: "0", remainingQty: "100", unitCost: 182000, unitName: "Cái", conversionFactor: "1" }
    ]
  }
]

const DEMO_PURCHASE_SUMMARY: PurchaseOrderSummary = {
  openCount: 2,
  partiallyReceivedCount: 0,
  awaitingDeliveryCount: 1,
  dueThisWeekCount: 1,
  payableAmount: 100700000
}
type PurchaseOrderListItem = PurchaseOrderDirectoryItem & {
  locationLabel?: string
}
const DEMO_PURCHASE_ROWS: PurchaseOrderListItem[] = DEMO_PURCHASE_ORDERS.map(
  (po) => {
    const supplier = DEMO_SUPPLIERS.find((item) => item.id === po.supplierId)
    return {
      id: po.id,
      code: po.code,
      createdAt: po.createdAt,
      supplier: { id: po.supplierId, name: supplier?.name ?? po.supplierId },
      branchId: null,
      quantityOrdered: po.items.reduce(
        (sum, item) => sum + Number(item.orderedQty),
        0
      ),
      quantityReceived: po.items.reduce(
        (sum, item) => sum + Number(item.receivedQty),
        0
      ),
      totalAmount: po.totalAmount,
      remainingAmount: po.items.reduce(
        (sum, item) => sum + Number(item.remainingQty) * item.unitCost,
        0
      ),
      status: po.status.toLowerCase() as PurchaseOrderDirectoryItem["status"],
      expectedDate: po.expectedDate,
      locationLabel:
        po.warehouseId === "wh-q1" ? "Kho Quận 1" : "Kho Tân Bình"
    }
  }
)
const UNASSIGNED_WAREHOUSE_SCOPE = "unassigned-warehouses"
const input =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-[#16866f] focus:ring-4 focus:ring-[#16866f]/10"
const money = (v: number) => `${v.toLocaleString("vi-VN")} ₫`
const quantity = (v: string) => v.replace(/\.0+$/, "")
const date = (v?: string | null) =>
  v ? new Date(v).toLocaleDateString("vi-VN") : "—"

const labels: Record<string, string> = {
  DRAFT: "Nháp",
  PENDING_APPROVAL: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  PARTIALLY_RECEIVED: "Nhận một phần",
  RECEIVED: "Đã nhận đủ",
  CANCELLED: "Đã hủy",
  ACTIVE: "Hoạt động",
  INACTIVE: "Ngừng hoạt động"
}

const statusBadgeClass: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600",
  PENDING_APPROVAL: "bg-violet-50 text-violet-700",
  APPROVED: "bg-sky-50 text-sky-700",
  PARTIALLY_RECEIVED: "bg-amber-50 text-amber-700",
  RECEIVED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-red-50 text-red-600",
  ACTIVE: "bg-emerald-50 text-emerald-700",
  INACTIVE: "bg-slate-100 text-slate-500"
}

export function SuppliersPage() {
  const qc = useQueryClient()
  const demo = Boolean(useStoreAuth((s) => s.tokens?.isDemo))
  const [tab, setTab] = useState<"purchases" | "suppliers">("purchases")
  const [search, setSearch] = useState("")
  const [poStatusFilter, setPoStatusFilter] = useState("ALL")
  const [purchasePage, setPurchasePage] = useState(1)
  const [supplierPage, setSupplierPage] = useState(1)
  const [supplierForm, setSupplierForm] = useState<"new" | Supplier | null>(
    null
  )
  const [purchaseForm, setPurchaseForm] = useState(false)
  const [receivingPoId, setReceivingPoId] = useState<string | null>(null)
  const [cancelPurchase, setCancelPurchase] =
    useState<PurchaseOrderListItem | null>(null)
  const [cancelReason, setCancelReason] = useState("")
  const [detail, setDetail] = useState<{
    type: "supplier" | "purchase"
    id: string
  } | null>(null)
  const [error, setError] = useState("")

  const suppliers = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => listSuppliers(),
    enabled: !demo
  })
  const supplierDirectory = useQuery({
    queryKey: ["supplier-directory", supplierPage, search],
    queryFn: () =>
      listSupplierDirectory({
        page: supplierPage,
        limit: 10,
        ...(search.trim() ? { q: search.trim() } : {})
      }),
    enabled: !demo && tab === "suppliers"
  })
  const purchaseDirectory = useQuery({
    queryKey: [
      "purchase-order-directory",
      purchasePage,
      poStatusFilter,
      tab === "purchases" ? search : ""
    ],
    queryFn: () =>
      listPurchaseOrderDirectory({
        page: purchasePage,
        limit: 10,
        ...(tab === "purchases" && search.trim()
          ? { q: search.trim() }
          : {}),
        ...(poStatusFilter !== "ALL"
          ? { status: poStatusFilter.toLowerCase() }
          : {})
      }),
    enabled: !demo && tab === "purchases"
  })
  const purchaseSummary = useQuery({
    queryKey: ["purchase-order-summary"],
    queryFn: () => getPurchaseOrderSummary(),
    enabled: !demo
  })
  const branches = useQuery({
    queryKey: ["branches"],
    queryFn: listBranches,
    enabled: !demo
  })
  const warehouses = useQuery({
    queryKey: ["inventory-warehouses"],
    queryFn: () => listWarehouses(),
    enabled: !demo
  })
  const variants = useQuery({
    queryKey: ["catalog-variants"],
    queryFn: listActiveVariants,
    enabled: !demo
  })
  const supplierDetail = useQuery({
    queryKey: ["supplier-detail", detail?.id],
    queryFn: () => getSupplier(detail!.id),
    enabled: detail?.type === "supplier"
  })
  const poDetail = useQuery({
    queryKey: ["purchase-detail", detail?.id],
    queryFn: () => getPurchaseOrder(detail!.id),
    enabled: detail?.type === "purchase" && !demo,
    retry: false
  })
  const receivingPoQuery = useQuery({
    queryKey: ["purchase-receive", receivingPoId],
    queryFn: () => getPurchaseOrder(receivingPoId!),
    enabled: Boolean(receivingPoId) && !demo
  })
  const receivingPurchaseOrder = demo
    ? DEMO_PURCHASE_ORDERS.find((po) => po.id === receivingPoId)
    : receivingPoQuery.data

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["suppliers"] }),
      qc.invalidateQueries({ queryKey: ["supplier-directory"] }),
      qc.invalidateQueries({ queryKey: ["purchase-orders"] }),
      qc.invalidateQueries({ queryKey: ["purchase-order-directory"] }),
      qc.invalidateQueries({ queryKey: ["purchase-order-summary"] }),
      qc.invalidateQueries({ queryKey: ["purchase-detail"] }),
      qc.invalidateQueries({ queryKey: ["inventory-stock"] }),
      qc.invalidateQueries({ queryKey: ["inventory-summary"] })
    ])

  const action = useMutation({
    mutationFn: async ({ kind, row }: { kind: string; row: Supplier }) => {
      if (kind === "delete") return deleteSupplier(row.id)
      return updateSupplier(row.id, {
        status: row.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
      })
    },
    onSuccess: async () => {
      setError("")
      await refresh()
    },
    onError: (e) =>
      setError(
        e instanceof Error && !axios.isAxiosError(e) ? e.message : apiError(e)
      )
  })
  const purchaseAction = useMutation({
    mutationFn: ({
      kind,
      id,
      reason
    }: {
      kind: "approve" | "cancel"
      id: string
      reason?: string
    }) =>
      kind === "approve"
        ? approvePurchaseOrder(id)
        : cancelPurchaseOrder(id, reason),
    onSuccess: async (_data, variables) => {
      setError("")
      if (variables.kind === "cancel") {
        setCancelPurchase(null)
        setCancelReason("")
      }
      await refresh()
    },
    onError: (e) =>
      setError(
        e instanceof Error && !axios.isAxiosError(e) ? e.message : apiError(e)
      )
  })

  const supplierList = useMemo(
    () => (demo ? DEMO_SUPPLIERS : suppliers.data ?? []),
    [demo, suppliers.data]
  )
  const visibleSuppliers = useMemo(() => {
    if (demo) {
      const query = search.trim().toLowerCase()
      const filtered = supplierList.filter(
        (supplier) =>
          !query ||
          `${supplier.code} ${supplier.name}`
            .toLowerCase()
            .includes(query)
      )
      return filtered.slice((supplierPage - 1) * 10, supplierPage * 10)
    }
    const fullSuppliers = new Map(supplierList.map((supplier) => [supplier.id, supplier]))
    return (supplierDirectory.data?.data ?? [])
      .map((supplier) => fullSuppliers.get(supplier.id))
      .filter((supplier): supplier is Supplier => Boolean(supplier))
  }, [demo, search, supplierDirectory.data, supplierList, supplierPage])
  const purchaseList = useMemo<PurchaseOrderListItem[]>(
    () => (demo ? DEMO_PURCHASE_ROWS : purchaseDirectory.data?.data ?? []),
    [demo, purchaseDirectory.data]
  )
  const selectedPurchaseOrder =
    detail?.type !== "purchase"
      ? undefined
      : demo
        ? DEMO_PURCHASE_ORDERS.find((po) => po.id === detail.id)
        : poDetail.data
  const summaryData = demo ? DEMO_PURCHASE_SUMMARY : purchaseSummary.data

  const pos = useMemo(() => {
    const raw = purchaseList
    if (!demo) return raw
    const query = search.trim().toLowerCase()
    return raw.filter((po) => {
      const matchesStatus =
        poStatusFilter === "ALL" || po.status.toUpperCase() === poStatusFilter
      const matchesSearch =
        !query || `${po.code} ${po.supplier.name}`.toLowerCase().includes(query)
      return matchesStatus && matchesSearch
    })
  }, [demo, purchaseList, poStatusFilter, search])

  const exportOrders = async () => {
    try {
      downloadBlob(
        await exportPurchaseOrders(),
        `don-mua-${new Date().toISOString().slice(0, 10)}.csv`
      )
    } catch (e) {
      setError(apiError(e))
    }
  }

  // a call still in flight has no value yet: placeholders, never a "0" or "Chưa có dữ liệu"
  const suppliersLoading =
    !demo && (suppliers.isLoading || supplierDirectory.isLoading)
  const purchasesLoading = !demo && purchaseDirectory.isLoading
  const summaryLoading = !demo && purchaseSummary.isLoading

  return (
    <main className="mx-auto max-w-[1480px] py-7">
      <DashboardHeader section="suppliers" />
      {demo && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#16866f]/20 bg-[#e6f5ee]/40 px-4 py-3 text-xs text-[#163d36]">
          <span className="flex items-center gap-2">
            <Sparkles size={16} className="text-[#16866f]" />
            <span>Đang hiển thị danh bạ nhà cung cấp & đơn mua hàng mẫu thực tế. Bạn có thể xem chi tiết đơn mua, phiếu nhập và danh bạ nhà cung ứng.</span>
          </span>
          <span className="rounded-md bg-[#16866f]/10 px-2.5 py-1 font-semibold text-[#16866f]">Trải nghiệm Demo</span>
        </div>
      )}
      <div className="mb-5 flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={demo} onClick={exportOrders}>
          <Download size={16} /> Xuất đơn mua
        </Button>
        <Button
          variant="outline"
          disabled={demo}
          onClick={() => setSupplierForm("new")}
        >
          <Plus size={16} /> Nhà cung cấp
        </Button>
        <Button
          disabled={demo}
          onClick={() => setPurchaseForm(true)}
          className="bg-[#16866f] text-white hover:bg-[#0f705d]"
        >
          <PackagePlus size={16} /> Tạo đơn mua
        </Button>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card
          loading={suppliersLoading}
          label="Nhà cung cấp"
          icon={<Truck size={18} />}
          accent="bg-teal-50 text-teal-700 ring-teal-100"
          value={
            supplierDirectory.data?.pagination.totalRecords ??
            supplierList.length
          }
        />
        <Card
          loading={summaryLoading}
          label="Đơn đang mở"
          icon={<ClipboardList size={18} />}
          accent="bg-indigo-50 text-indigo-700 ring-indigo-100"
          value={summaryData?.openCount ?? (purchaseSummary.isError ? "—" : 0)}
        />
        <Card
          loading={summaryLoading}
          label="Chờ giao"
          icon={<Clock3 size={18} />}
          accent="bg-amber-50 text-amber-700 ring-amber-100"
          value={summaryData?.awaitingDeliveryCount ?? 0}
        />
        <Card
          loading={summaryLoading}
          label="Nhận một phần"
          icon={<PackageCheck size={18} />}
          accent="bg-sky-50 text-sky-700 ring-sky-100"
          value={summaryData?.partiallyReceivedCount ?? 0}
        />
        <Card
          loading={summaryLoading}
          label="Giá trị phải trả"
          icon={<WalletCards size={18} />}
          accent="bg-violet-50 text-violet-700 ring-violet-100"
          value={money(summaryData?.payableAmount ?? 0)}
        />
      </div>

      {error && !cancelPurchase && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
          {error}
        </p>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_3px_15px_rgba(20,50,45,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="flex gap-1">
            <Tab
              active={tab === "purchases"}
              onClick={() => {
                setTab("purchases")
                setPurchasePage(1)
                setSupplierPage(1)
                setSearch("")
              }}
            >
              <PackagePlus size={15} /> Đơn mua hàng
            </Tab>
            <Tab
              active={tab === "suppliers"}
              onClick={() => {
                setTab("suppliers")
                setPurchasePage(1)
                setSupplierPage(1)
                setSearch("")
              }}
            >
              <Truck size={15} /> Nhà cung cấp
            </Tab>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab === "purchases" && (
              <select
                value={poStatusFilter}
                onChange={(e) => {
                  setPoStatusFilter(e.target.value)
                  setPurchasePage(1)
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 outline-none"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="DRAFT">Nháp</option>
                <option value="APPROVED">Đã duyệt (Chờ nhận)</option>
                <option value="PARTIALLY_RECEIVED">Nhận một phần</option>
                <option value="RECEIVED">Đã nhận đủ</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            )}
            <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs text-slate-400 focus-within:border-[#16866f]">
              <Search size={14} />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPurchasePage(1)
                  setSupplierPage(1)
                }}
                placeholder={
                  tab === "suppliers"
                    ? "Tên hoặc mã NCC..."
                    : "Mã đơn mua, tên NCC..."
                }
                className="w-48 text-slate-700 outline-none"
              />
            </label>
          </div>
        </div>

        {tab === "suppliers" ? (
          <>
            {!demo && supplierDirectory.isError && (
              <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                {apiError(supplierDirectory.error)}
              </p>
            )}
            <SupplierRows
              loading={suppliersLoading}
              rows={visibleSuppliers}
              pending={action.isPending}
              detail={(x) => setDetail({ type: "supplier", id: x.id })}
              edit={setSupplierForm}
              act={(kind, row) => action.mutate({ kind, row })}
            />
            {(() => {
              const filteredDemoCount = demo
                ? supplierList.filter((supplier) => {
                    const query = search.trim().toLowerCase()
                    return (
                      !query ||
                      `${supplier.code} ${supplier.name}`
                        .toLowerCase()
                        .includes(query)
                    )
                  }).length
                : supplierDirectory.data?.pagination.totalRecords ?? 0
              const totalPages = demo
                ? Math.max(1, Math.ceil(filteredDemoCount / 10))
                : supplierDirectory.data?.pagination.totalPages ?? 0
              return totalPages > 1 ? (
                <nav
                  aria-label="Phân trang nhà cung cấp"
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600"
                >
                  <span>
                    Trang <b className="text-[#163d36]">{supplierPage}</b> / {totalPages} · 10 nhà cung cấp mỗi trang ·{" "}
                    {filteredDemoCount} nhà cung cấp
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={supplierPage <= 1 || supplierDirectory.isFetching}
                      onClick={() => setSupplierPage((page) => page - 1)}
                    >
                      Trang trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        supplierPage >= totalPages || supplierDirectory.isFetching
                      }
                      onClick={() => setSupplierPage((page) => page + 1)}
                    >
                      Trang sau
                    </Button>
                  </div>
                </nav>
              ) : null
            })()}
          </>
        ) : (
          <>
            {purchaseDirectory.isError && (
              <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                {apiError(purchaseDirectory.error)}
              </p>
            )}
            <PurchaseRows
              loading={purchasesLoading}
              rows={pos}
              branches={branches.data?.data ?? []}
              pending={purchaseAction.isPending}
              detail={(x) => setDetail({ type: "purchase", id: x.id })}
              onOpenReceive={(x) => setReceivingPoId(x.id)}
              onApprove={(id) => purchaseAction.mutate({ kind: "approve", id })}
              onCancel={(row) => {
                purchaseAction.reset()
                setError("")
                setCancelReason("")
                setCancelPurchase(row)
              }}
            />
            {!demo &&
              purchaseDirectory.data &&
              purchaseDirectory.data.pagination.totalPages > 1 && (
                <nav
                  aria-label="Phân trang đơn mua hàng"
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600"
                >
                  <span>
                    Trang{" "}
                    <b className="text-[#163d36]">
                      {purchaseDirectory.data.pagination.currentPage}
                    </b>{" "}
                    / {purchaseDirectory.data.pagination.totalPages} · 10 đơn mỗi trang ·{" "}
                    {purchaseDirectory.data.pagination.totalRecords} đơn
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={purchasePage <= 1 || purchaseDirectory.isFetching}
                      onClick={() => setPurchasePage((page) => page - 1)}
                    >
                      Trang trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        purchasePage >= purchaseDirectory.data.pagination.totalPages ||
                        purchaseDirectory.isFetching
                      }
                      onClick={() => setPurchasePage((page) => page + 1)}
                    >
                      Trang sau
                    </Button>
                  </div>
                </nav>
              )}
          </>
        )}
      </section>

      {supplierForm && (
        <SupplierForm
          initial={supplierForm === "new" ? null : supplierForm}
          close={() => setSupplierForm(null)}
          saved={async () => {
            setSupplierForm(null)
            await refresh()
          }}
        />
      )}

      {purchaseForm && (
        <PurchaseForm
          suppliers={suppliers.data ?? []}
          branches={branches.data?.data ?? []}
          warehouses={warehouses.data ?? []}
          variants={variants.data ?? []}
          close={() => setPurchaseForm(false)}
          saved={async () => {
            setPurchaseForm(false)
            await refresh()
          }}
        />
      )}

      {cancelPurchase && (
        <Modal
          title={`Hủy đơn mua ${cancelPurchase.code}`}
          close={() => {
            if (purchaseAction.isPending) return
            setCancelPurchase(null)
            setCancelReason("")
            setError("")
            purchaseAction.reset()
          }}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              const reason = cancelReason.trim()
              if (!reason) return
              purchaseAction.mutate({
                kind: "cancel",
                id: cancelPurchase.id,
                reason
              })
            }}
            className="space-y-4"
          >
            <label
              htmlFor="purchase-cancel-reason"
              className="block text-sm font-medium text-slate-700"
            >
              Lý do hủy <span className="text-red-600">*</span>
              <textarea
                id="purchase-cancel-reason"
                required
                maxLength={300}
                rows={4}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="Nhập lý do hủy đơn mua..."
                className={`${input} h-auto min-h-24 resize-y py-2`}
              />
            </label>
            {purchaseAction.isError && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                {apiError(purchaseAction.error)}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={purchaseAction.isPending}
                onClick={() => {
                  setCancelPurchase(null)
                  setCancelReason("")
                  setError("")
                  purchaseAction.reset()
                }}
              >
                Quay lại
              </Button>
              <Button
                type="submit"
                disabled={!cancelReason.trim() || purchaseAction.isPending}
                className="bg-red-600 text-white hover:bg-red-700"
              >
                {purchaseAction.isPending ? "Đang hủy..." : "Xác nhận hủy"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {receivingPoId && receivingPurchaseOrder && (
        <ReceivePurchaseModal
          po={receivingPurchaseOrder}
          variants={variants.data ?? []}
          close={() => setReceivingPoId(null)}
          saved={async () => {
            setReceivingPoId(null)
            await refresh()
          }}
        />
      )}
      {receivingPoId && !demo && !receivingPoQuery.data && (
        <Modal
          title="Đang tải đơn mua"
          close={() => setReceivingPoId(null)}
        >
          {receivingPoQuery.isError ? (
            <p role="alert" className="text-sm text-red-600">
              {apiError(receivingPoQuery.error)}
            </p>
          ) : (
            <p className="text-sm text-slate-500">Đang tải thông tin đơn mua...</p>
          )}
        </Modal>
      )}

      {detail && (
        <Detail
          supplier={
            detail.type === "supplier" ? supplierDetail.data : undefined
          }
          supplierLoading={
            detail.type === "supplier" && supplierDetail.isLoading
          }
          supplierError={
            detail.type === "supplier" && supplierDetail.isError
              ? apiError(supplierDetail.error)
              : undefined
          }
          po={selectedPurchaseOrder}
          poLoading={detail.type === "purchase" && !demo && poDetail.isLoading}
          poError={
            detail.type === "purchase"
              ? demo
                ? selectedPurchaseOrder
                  ? undefined
                  : "Không tìm thấy đơn mua mẫu."
                : poDetail.isError
                  ? apiError(poDetail.error)
                  : undefined
              : undefined
          }
          poSupplierName={
            selectedPurchaseOrder
              ? supplierList.find(
                  (supplier) => supplier.id === selectedPurchaseOrder.supplierId
                )?.name
              : undefined
          }
          poWarehouseName={
            selectedPurchaseOrder
              ? demo
                ? selectedPurchaseOrder.warehouseId === "wh-q1"
                  ? "Kho Quận 1"
                  : "Kho Tân Bình"
                : warehouses.data?.find(
                    (warehouse) =>
                      warehouse.id === selectedPurchaseOrder.warehouseId
                  )?.name ?? selectedPurchaseOrder.warehouseId
              : undefined
          }
          variants={variants.data ?? []}
          close={() => setDetail(null)}
        />
      )}
    </main>
  )
}

function SupplierRows({
  loading = false,
  rows,
  pending,
  detail,
  edit,
  act
}: {
  loading?: boolean
  rows: Supplier[]
  pending: boolean
  detail: (x: Supplier) => void
  edit: (x: Supplier) => void
  act: (k: string, x: Supplier) => void
}) {
  return (
    <Table empty={!rows.length} loading={loading}>
      <table className="w-full min-w-[1000px] text-left text-sm">
        <thead>
          <tr>
            <th>Mã</th>
            <th>Nhà cung cấp</th>
            <th>Liên hệ</th>
            <th>Địa chỉ</th>
            <th>Trạng thái</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td className="font-mono font-semibold text-slate-700">
                {x.code}
              </td>
              <td>
                <button
                  className="font-semibold text-[#16866f] hover:underline"
                  onClick={() => detail(x)}
                >
                  {x.name}
                </button>
              </td>
              <td>
                {x.phone ?? "—"}
                <small>{x.email ?? ""}</small>
              </td>
              <td>{x.address ?? "—"}</td>
              <td>
                <span
                  className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    statusBadgeClass[x.status] ?? "bg-slate-100 text-slate-600"
                  }`}
                >
                  {labels[x.status]}
                </span>
              </td>
              <td>
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => edit(x)}>
                    <Pencil size={14} /> Sửa
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => act("toggle", x)}
                  >
                    {x.status === "ACTIVE" ? "Ngừng" : "Kích hoạt"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => act("delete", x)}
                    className="text-red-600"
                  >
                    Xóa
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Table>
  )
}

function PurchaseRows({
  loading = false,
  rows,
  branches,
  pending,
  detail,
  onOpenReceive,
  onApprove,
  onCancel
}: {
  loading?: boolean
  rows: PurchaseOrderListItem[]
  branches: Branch[]
  pending: boolean
  detail: (x: PurchaseOrderListItem) => void
  onOpenReceive: (x: PurchaseOrderListItem) => void
  onApprove: (id: string) => void
  onCancel: (x: PurchaseOrderListItem) => void
}) {
  const branchNames = new Map(branches.map((x) => [x.id, x.name]))
  return (
    <Table empty={!rows.length} loading={loading}>
      <table className="w-full min-w-[1100px] text-left text-sm">
        <thead>
          <tr>
            <th>Mã đơn</th>
            <th>Nhà cung cấp</th>
            <th>Chi nhánh nhận</th>
            <th>Dự kiến</th>
            <th>Giá trị</th>
            <th>Tiến độ nhận</th>
            <th>Trạng thái</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td>
                <button
                  onClick={() => detail(x)}
                  className="whitespace-nowrap font-mono font-semibold text-[#16866f] hover:underline"
                >
                  {x.code}
                </button>
                <small>Tạo ngày {date(x.createdAt)}</small>
              </td>
              <td className="font-medium text-slate-700">
                {x.supplier.name}
              </td>
              <td>
                {x.locationLabel ??
                  (x.branchId
                    ? branchNames.get(x.branchId) ?? "Chi nhánh"
                    : "Chưa phân chi nhánh")}
              </td>
              <td>{date(x.expectedDate)}</td>
              <td className="font-semibold text-slate-800">
                {money(x.totalAmount)}
              </td>
              <td>
                <span className="font-medium text-slate-700">
                  {x.quantityReceived.toLocaleString("vi-VN")} /{" "}
                  {x.quantityOrdered.toLocaleString("vi-VN")}
                </span>
              </td>
              <td>
                <span
                  className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    statusBadgeClass[x.status.toUpperCase()] ??
                    "bg-slate-100 text-slate-600"
                  }`}
                >
                  {labels[x.status.toUpperCase()] ?? x.status}
                </span>
              </td>
              <td>
                <div className="flex justify-end gap-1">
                  {x.status === "draft" && (
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() => onApprove(x.id)}
                      className="gap-1 bg-[#16866f] text-white hover:bg-[#0f705d]"
                    >
                      <Check size={14} /> Duyệt
                    </Button>
                  )}
                  {["approved", "partially_received"].includes(x.status) && (
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() => onOpenReceive(x)}
                      className="gap-1 bg-[#16866f] text-white hover:bg-[#0f705d]"
                    >
                      <PackageCheck size={14} /> Nhận hàng
                    </Button>
                  )}
                  {["draft", "approved"].includes(x.status) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => onCancel(x)}
                    >
                      Hủy
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Table>
  )
}

export function SupplierForm({
  initial,
  close,
  saved
}: {
  initial: Supplier | null
  close: () => void
  saved: () => Promise<void>
}) {
  // The list endpoint omits taxCode and note, so editing loads the full record.
  const full = useQuery({
    queryKey: ["supplier-detail", initial?.id],
    queryFn: () => getSupplier(initial!.id),
    enabled: Boolean(initial),
    retry: false
  })
  if (initial && full.isLoading) {
    return (
      <Modal title="Cập nhật nhà cung cấp" close={close}>
        <p className="text-sm text-slate-500">Đang tải nhà cung cấp...</p>
      </Modal>
    )
  }
  return (
    <SupplierFormFields
      initial={initial ? { ...initial, ...(full.data ?? {}) } : null}
      close={close}
      saved={saved}
    />
  )
}

function SupplierFormFields({
  initial,
  close,
  saved
}: {
  initial: Supplier | null
  close: () => void
  saved: () => Promise<void>
}) {
  const initialValues = {
    code: initial?.code ?? "",
    name: initial?.name ?? "",
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    address: initial?.address ?? "",
    taxCode: initial?.taxCode ?? "",
    note: initial?.note ?? ""
  }
  const [v, setV] = useState(initialValues)
  const [error, setError] = useState("")
  const m = useMutation({
    mutationFn: async () => {
      const code = v.code.trim()
      const name = v.name.trim()
      const phone = v.phone.trim()
      const email = v.email.trim()
      const taxCode = v.taxCode.trim()

      if (!code || !name) {
        throw new Error("Vui lòng nhập mã và tên nhà cung cấp.")
      }
      if (!/^[A-Za-z0-9_-]+$/.test(code)) {
        throw new Error("Mã nhà cung cấp chỉ được dùng chữ, số, dấu gạch ngang hoặc dấu gạch dưới.")
      }
      if (phone && !/^\+?[0-9]{8,15}$/.test(phone)) {
        throw new Error("Số điện thoại phải gồm 8–15 chữ số, có thể bắt đầu bằng dấu +.")
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("Email nhà cung cấp chưa đúng định dạng.")
      }
      if (taxCode && !/^[0-9]{10}([0-9]{3})?$/.test(taxCode)) {
        throw new Error("Mã số thuế phải gồm 10 hoặc 13 chữ số.")
      }

      if (!initial) {
        return createSupplier({
          code,
          name,
          phone: phone || undefined,
          email: email || undefined,
          address: v.address.trim() || undefined,
          taxCode: taxCode || undefined,
          note: v.note.trim() || undefined
        })
      }
      // Send only what the user changed so untouched fields are never wiped.
      const normalized = {
        name,
        phone,
        email,
        address: v.address.trim(),
        taxCode,
        note: v.note.trim()
      }
      const changed = Object.fromEntries(
        (["name", "phone", "email", "address", "taxCode", "note"] as const)
          .filter((k) => normalized[k] !== (initialValues[k]?.trim() ?? ""))
          .map((k) => [k, normalized[k]])
      )
      if (Object.keys(changed).length === 0) return null
      return updateSupplier(initial.id, changed)
    },
    onSuccess: saved,
    onError: (e) =>
      setError(
        e instanceof Error && !axios.isAxiosError(e) ? e.message : apiError(e)
      )
  })
  return (
    <Modal
      title={initial ? "Cập nhật nhà cung cấp" : "Thêm nhà cung cấp"}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          m.mutate()
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        {(
          ["code", "name", "phone", "email", "address", "taxCode"] as const
        ).map((k) => (
          <Field
            key={k}
            label={
              {
                code: "Mã NCC *",
                name: "Tên NCC *",
                phone: "Điện thoại",
                email: "Email",
                address: "Địa chỉ",
                taxCode: "Mã số thuế"
              }[k]
            }
          >
            <input
              className={input}
              required={k === "code" || k === "name"}
              disabled={Boolean(initial && k === "code")}
              type="text"
              inputMode={
                k === "phone" || k === "taxCode" ? "numeric" :
                k === "email" ? "email" : "text"
              }
              maxLength={
                k === "code" ? 30 :
                k === "name" ? 200 :
                k === "phone" ? 16 :
                k === "email" ? 254 :
                k === "address" ? 300 :
                13
              }
              autoComplete={k === "email" ? "email" : k === "phone" ? "tel" : "off"}
              placeholder={
                k === "code" ? "Ví dụ: NCC-CAUDAT" :
                k === "name" ? "Tên pháp nhân hoặc tên nhà cung cấp" :
                k === "phone" ? "0901234567" :
                k === "email" ? "supplier@example.com" :
                k === "address" ? "Số nhà, đường, phường/xã, tỉnh/thành" :
                k === "taxCode" ? "10 hoặc 13 chữ số" : undefined
              }
              value={v[k]}
              onChange={(e) => setV((old) => ({ ...old, [k]: e.target.value }))}
            />
          </Field>
        ))}
        <label className="text-xs text-slate-600 sm:col-span-2">
          Ghi chú
          <textarea
            className="mt-1 min-h-20 w-full rounded-lg border p-3 text-sm"
            maxLength={1000}
            value={v.note}
            onChange={(e) => setV((old) => ({ ...old, note: e.target.value }))}
          />
        </label>
        {error && (
          <p className="text-sm text-red-600 sm:col-span-2">{error}</p>
        )}
        <Actions pending={m.isPending} close={close} label="Lưu nhà cung cấp" />
      </form>
    </Modal>
  )
}

type PoDraftLine = {
  id: string
  skuId: string
  productQuery: string
  qty: string
  cost: string
}

export function PurchaseForm({
  suppliers,
  branches,
  warehouses,
  variants,
  close,
  saved
}: {
  suppliers: Supplier[]
  branches: Branch[]
  warehouses: Warehouse[]
  variants: CatalogVariant[]
  close: () => void
  saved: () => Promise<void>
}) {
  const [supplierId, setSupplierId] = useState("")
  const [supplierQuery, setSupplierQuery] = useState("")
  const [supplierOptionsOpen, setSupplierOptionsOpen] = useState(false)
  const activeSuppliers = useMemo(
    () => suppliers.filter((supplier) => supplier.status === "ACTIVE"),
    [suppliers]
  )
  const filteredSuppliers = useMemo(() => {
    const query = supplierQuery.trim().toLocaleLowerCase("vi")
    if (!query) return activeSuppliers
    return activeSuppliers.filter((supplier) =>
      `${supplier.name} ${supplier.code}`.toLocaleLowerCase("vi").includes(query)
    )
  }, [activeSuppliers, supplierQuery])
  const activeBranches = useMemo(
    () => branches.filter((branch) => branch.status === "active"),
    [branches]
  )
  const unassignedWarehouses = useMemo(
    () =>
      warehouses.filter(
        (warehouse) =>
          warehouse.status === "ACTIVE" &&
          warehouse.branchId === null &&
          (warehouse.kind === "CENTRAL" || warehouse.kind === "QUARANTINE")
      ),
    [warehouses]
  )
  const [branchId, setBranchId] = useState(
    activeBranches[0]?.id ?? ""
  )
  const [warehouseId, setWarehouseId] = useState("")
  const [productOptionsLineId, setProductOptionsLineId] = useState<string | null>(
    null
  )
  const branchWarehouses = useMemo(
    () => {
      if (branchId === UNASSIGNED_WAREHOUSE_SCOPE) return unassignedWarehouses
      return warehouses.filter(
        (warehouse) =>
          warehouse.status === "ACTIVE" &&
          warehouse.kind === "BRANCH" &&
          warehouse.branchId === branchId
      )
    },
    [branchId, unassignedWarehouses, warehouses]
  )
  const [expectedDate, setExpectedDate] = useState("")
  const [note, setNote] = useState("")
  const [lines, setLines] = useState<PoDraftLine[]>([
    { id: "po-line-1", skuId: "", productQuery: "", qty: "", cost: "" }
  ])
  const [error, setError] = useState("")

  useEffect(() => {
    if (
      branchId === UNASSIGNED_WAREHOUSE_SCOPE &&
      unassignedWarehouses.length > 0
    ) {
      return
    }
    if (!activeBranches.some((branch) => branch.id === branchId)) {
      setBranchId(
        activeBranches[0]?.id ??
          (unassignedWarehouses.length > 0 ? UNASSIGNED_WAREHOUSE_SCOPE : "")
      )
    }
  }, [activeBranches, branchId, unassignedWarehouses])

  useEffect(() => {
    setWarehouseId((current) =>
      branchWarehouses.some((warehouse) => warehouse.id === current)
        ? current
        : branchWarehouses.find((warehouse) => warehouse.isDefault)?.id ??
          branchWarehouses[0]?.id ??
          ""
    )
  }, [branchWarehouses])

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: `po-line-${Date.now()}-${prev.length}`,
        skuId: "",
        productQuery: "",
        qty: "",
        cost: ""
      }
    ])
  }

  const updateLine = (
    id: string,
    field: keyof Omit<PoDraftLine, "id">,
    val: string
  ) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l
        if (field === "skuId") {
          return { ...l, skuId: val, cost: val === l.skuId ? l.cost : "" }
        }
        return { ...l, [field]: val }
      })
    )
  }

  const removeLine = (id: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev))
  }

  const totalAmount = useMemo(
    () =>
      lines.reduce(
        (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.cost) || 0),
        0
      ),
    [lines]
  )

  const m = useMutation({
    mutationFn: async () => {
      if (!supplierId) {
        throw new Error("Vui lòng chọn nhà cung cấp.")
      }
      if (!warehouseId) {
        throw new Error("Vui lòng chọn kho nhận.")
      }
      const seen = new Set<string>()
      const validItems = lines.map((l) => {
        if (!l.skuId || !l.qty || Number(l.qty) <= 0 || Number(l.cost) < 0) {
          throw new Error(
            "Vui lòng chọn sản phẩm, số lượng (>0) và đơn giá hợp lệ cho mọi dòng."
          )
        }
        if (seen.has(l.skuId)) {
          throw new Error(
            "Một sản phẩm đang bị chọn lặp lại trên nhiều dòng. Hãy gộp số lượng."
          )
        }
        seen.add(l.skuId)
        return {
          skuId: l.skuId,
          orderedQty: Number(l.qty).toFixed(3),
          unitCost: Number(l.cost)
        }
      })

      return createPurchaseOrder({
        supplierId,
        warehouseId,
        expectedDate: expectedDate || undefined,
        note: note || undefined,
        items: validItems
      })
    },
    onSuccess: saved,
    onError: (e) =>
      setError(e instanceof Error && !axios.isAxiosError(e) ? e.message : apiError(e))
  })

  return (
    <Modal title="Tạo đơn mua hàng (PO)" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError("")
          m.mutate()
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <Field label="Nhà cung cấp *">
          <div className="relative" onBlur={() => setSupplierOptionsOpen(false)}>
            <Search
              aria-hidden="true"
              size={15}
              className="absolute inset-y-0 left-3 my-auto text-slate-400"
            />
            <input
              className={`block ${input} pl-9 ${supplierId ? "pr-9" : ""}`}
              type="text"
              role="combobox"
              aria-label="Nhà cung cấp *"
              aria-expanded={supplierOptionsOpen}
              aria-controls="purchase-supplier-options"
              aria-autocomplete="list"
              autoComplete="off"
              required
              readOnly={Boolean(supplierId)}
              value={supplierQuery}
              placeholder="Tìm theo tên hoặc mã NCC..."
              onFocus={() => {
                if (!supplierId) setSupplierOptionsOpen(true)
              }}
              onChange={(event) => {
                setSupplierId("")
                setSupplierQuery(event.target.value)
                setSupplierOptionsOpen(true)
              }}
            />
            {supplierId && (
              <button
                type="button"
                aria-label="Xóa nhà cung cấp đã chọn"
                onClick={() => {
                  setSupplierId("")
                  setSupplierQuery("")
                  setSupplierOptionsOpen(true)
                }}
                className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-700"
              >
                <X size={15} />
              </button>
            )}
            {supplierOptionsOpen && (
              <div
                id="purchase-supplier-options"
                role="listbox"
                aria-label="Kết quả nhà cung cấp"
                className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
              >
                {filteredSuppliers.length > 0 ? (
                  filteredSuppliers.map((supplier) => (
                    <button
                      key={supplier.id}
                      type="button"
                      role="option"
                      aria-selected={supplier.id === supplierId}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setSupplierId(supplier.id)
                        setSupplierQuery(`${supplier.name} (${supplier.code})`)
                        setSupplierOptionsOpen(false)
                      }}
                      className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50"
                    >
                      <span className="font-medium text-[#163d36]">
                        {supplier.name}
                      </span>
                      <small className="mt-0.5 block text-xs text-slate-500">
                        Mã NCC: {supplier.code}
                      </small>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-4 text-center text-sm text-slate-500">
                    Không tìm thấy nhà cung cấp phù hợp.
                  </p>
                )}
              </div>
            )}
          </div>
        </Field>

        <Field label="Chi nhánh *">
          <select
            className={input}
            required
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">Chọn chi nhánh</option>
            {activeBranches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name} ({branch.code})
              </option>
            ))}
            {unassignedWarehouses.length > 0 && (
              <option value={UNASSIGNED_WAREHOUSE_SCOPE}>
                Kho trung tâm / cách ly
              </option>
            )}
          </select>
        </Field>

        <Field label="Kho nhận *">
          <select
            className={input}
            required
            disabled={!branchId || branchWarehouses.length === 0}
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
          >
            <option value="">
              {!branchId
                ? "Chọn chi nhánh trước"
                : branchWarehouses.length
                  ? "Chọn kho"
                  : "Chi nhánh chưa có kho hoạt động"}
            </option>
            {branchWarehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name} ({warehouse.code})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Ngày giao dự kiến">
          <input
            className={input}
            type="date"
            value={expectedDate}
            onChange={(e) => setExpectedDate(e.target.value)}
          />
        </Field>

        <div className="sm:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Danh sách sản phẩm đặt mua ({lines.length} dòng) *
            </span>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
            {lines.map((line, index) => (
              <div
                key={line.id}
                className="relative rounded-lg border border-slate-200/80 bg-white p-2.5"
              >
                <label className="block pr-10 pt-1 text-[11px] font-medium text-slate-600">
                  Sản phẩm #{index + 1} *
                  <div
                    className="relative"
                    onBlur={() => {
                      if (productOptionsLineId === line.id) {
                        setProductOptionsLineId(null)
                      }
                    }}
                  >
                    <Search
                      aria-hidden="true"
                      size={15}
                      className="absolute inset-y-0 left-3 my-auto text-slate-400"
                    />
                    <input
                      className={`${input} block pl-9 ${line.skuId ? "pr-9" : ""}`}
                      type="text"
                      role="combobox"
                      aria-label={`Sản phẩm #${index + 1} *`}
                      aria-expanded={productOptionsLineId === line.id}
                      aria-controls={`purchase-product-options-${line.id}`}
                      aria-autocomplete="list"
                      autoComplete="off"
                      required
                      readOnly={Boolean(line.skuId)}
                      value={line.productQuery}
                      placeholder="Tìm theo tên sản phẩm hoặc SKU..."
                      onFocus={() => {
                        if (!line.skuId) setProductOptionsLineId(line.id)
                      }}
                      onChange={(event) => {
                        updateLine(line.id, "skuId", "")
                        updateLine(line.id, "productQuery", event.target.value)
                        setProductOptionsLineId(line.id)
                      }}
                    />
                    {line.skuId && (
                      <button
                        type="button"
                        aria-label={`Xóa sản phẩm #${index + 1}`}
                        onClick={() => {
                          updateLine(line.id, "skuId", "")
                          updateLine(line.id, "productQuery", "")
                          setProductOptionsLineId(line.id)
                        }}
                        className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-700"
                      >
                        <X size={15} />
                      </button>
                    )}
                    {productOptionsLineId === line.id && !line.skuId && (
                      <div
                        id={`purchase-product-options-${line.id}`}
                        role="listbox"
                        aria-label={`Kết quả sản phẩm #${index + 1}`}
                        className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
                      >
                        {variants.filter((variant) => {
                          const query = line.productQuery
                            .trim()
                            .toLocaleLowerCase("vi")
                          return (
                            !query ||
                            `${variant.name} ${variant.label ?? ""} ${variant.skuCode}`
                              .toLocaleLowerCase("vi")
                              .includes(query)
                          )
                        }).length > 0 ? (
                          variants
                            .filter((variant) => {
                              const query = line.productQuery
                                .trim()
                                .toLocaleLowerCase("vi")
                              return (
                                !query ||
                                `${variant.name} ${variant.label ?? ""} ${variant.skuCode}`
                                  .toLocaleLowerCase("vi")
                                  .includes(query)
                              )
                            })
                            .map((variant) => (
                              <button
                                key={variant.variantId}
                                type="button"
                                role="option"
                                aria-selected={false}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => {
                                  updateLine(line.id, "skuId", variant.variantId)
                                  updateLine(
                                    line.id,
                                    "productQuery",
                                    `${variant.name}${variant.label ? ` - ${variant.label}` : ""} (${variant.skuCode})`
                                  )
                                  setProductOptionsLineId(null)
                                }}
                                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50"
                              >
                                <span className="font-medium text-[#163d36]">
                                  {variant.name}
                                  {variant.label ? ` - ${variant.label}` : ""}
                                </span>
                                <small className="mt-0.5 block text-xs text-slate-500">
                                  SKU: {variant.skuCode}
                                </small>
                              </button>
                            ))
                        ) : (
                          <p className="px-3 py-4 text-center text-sm text-slate-500">
                            Không tìm thấy sản phẩm phù hợp.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </label>

                <button
                  type="button"
                  disabled={lines.length === 1}
                  onClick={() => removeLine(line.id)}
                  title="Xóa dòng"
                  aria-label={`Xóa dòng sản phẩm #${index + 1}`}
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 transition hover:bg-red-100 hover:text-red-700 disabled:cursor-not-allowed disabled:bg-red-50/50 disabled:text-red-300"
                >
                  <Trash2 size={15} />
                </button>

                <div className="mt-2 grid grid-cols-2 items-end gap-2.5">
                  <label className="text-[11px] font-medium text-slate-600">
                    Số lượng *
                    <input
                      className={`${input} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                      required
                      min="0.001"
                      step="0.001"
                      type="number"
                      value={line.qty}
                      onChange={(e) =>
                        updateLine(line.id, "qty", e.target.value)
                      }
                    />
                  </label>

                  <label className="text-[11px] font-medium text-slate-600">
                    Đơn giá nhập (₫) *
                    <input
                      className={`${input} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                      required
                      min="0"
                      step="1"
                      type="number"
                      value={line.cost}
                      onChange={(e) =>
                        updateLine(line.id, "cost", e.target.value)
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={addLine}
              className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-[#16866f]/35 bg-[#e6f5ee] px-3 py-2 text-xs font-semibold text-[#16866f] transition hover:bg-[#d4ede2]"
            >
              <Plus size={13} /> Thêm dòng sản phẩm
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#f4fbf8] px-3.5 py-2.5 text-xs">
            <span className="text-slate-600">
              Tổng cộng giá trị đơn mua ({lines.length} SKU):
            </span>
            <span className="text-base font-bold text-[#16866f]">
              {money(totalAmount)}
            </span>
          </div>
        </div>

        <label className="block text-xs font-medium text-slate-600 sm:col-span-2">
          Ghi chú đơn mua
          <input
            className={input}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Điều khoản giao hàng, chiết khấu..."
          />
        </label>

        {error && (
          <p className="text-sm text-red-600 sm:col-span-2">{error}</p>
        )}
        <Actions pending={m.isPending} close={close} label="Tạo đơn mua" />
      </form>
    </Modal>
  )
}

function ReceivePurchaseModal({
  po,
  variants,
  close,
  saved
}: {
  po: PurchaseOrder
  variants: CatalogVariant[]
  close: () => void
  saved: () => Promise<void>
}) {
  const names = new Map(
    variants.map((x) => [
      x.variantId,
      `${x.name}${x.label ? ` - ${x.label}` : ""} (${x.skuCode})`
    ])
  )
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      po.items.map((item) => [item.skuId, String(Number(item.remainingQty))])
    )
  )
  const [note, setNote] = useState("")
  const [error, setError] = useState("")

  const receiveMutation = useMutation({
    mutationFn: async () => {
      const itemsToReceive = po.items
        .map((item) => ({
          skuId: item.skuId,
          qty: Number(quantities[item.skuId] || 0).toFixed(3),
          unitCost: item.unitCost
        }))
        .filter((i) => Number(i.qty) > 0)

      if (itemsToReceive.length === 0) {
        throw new Error("Vui lòng nhập số lượng thực nhận lớn hơn 0 cho ít nhất 1 mặt hàng.")
      }

      return receivePurchaseOrder(po.id, {
        items: itemsToReceive,
        note: note.trim() || undefined
      })
    },
    onSuccess: saved,
    onError: (e) =>
      setError(e instanceof Error && !axios.isAxiosError(e) ? e.message : apiError(e))
  })

  return (
    <Modal title={`Nhận hàng từ đơn mua ${po.code}`} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError("")
          receiveMutation.mutate()
        }}
        className="space-y-4"
      >
        <p className="text-xs text-slate-500">
          Nhập số lượng thực nhận đợt này cho từng SKU. Bạn có thể nhận một phần
          (đơn chuyển sang <b>Nhận một phần</b>) hoặc nhận đủ toàn bộ phần còn lại.
        </p>

        <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-3">
          {po.items.map((item) => {
            const rem = Number(item.remainingQty)
            return (
              <div
                key={item.id}
                className="grid items-center gap-3 rounded-lg border border-slate-200/80 bg-white p-3 sm:grid-cols-[1fr_140px]"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {names.get(item.skuId) ?? item.skuId}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Đặt: <b>{Number(item.orderedQty)}</b> · Đã nhận:{" "}
                    <b>{Number(item.receivedQty)}</b> · Còn lại:{" "}
                    <b className="text-[#16866f]">{rem}</b> · Giá vốn:{" "}
                    {money(item.unitCost)}
                  </p>
                </div>
                <label className="text-xs font-medium text-slate-600">
                  SL nhận đợt này
                  <input
                    className={`${input} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                    type="number"
                    min="0"
                    max={rem}
                    step="0.001"
                    disabled={rem <= 0}
                    value={quantities[item.skuId] ?? "0"}
                    onChange={(e) =>
                      setQuantities((prev) => ({
                        ...prev,
                        [item.skuId]: e.target.value
                      }))
                    }
                  />
                </label>
              </div>
            )
          })}
        </div>

        <label className="block text-xs font-medium text-slate-600">
          Ghi chú biên bản giao nhận
          <input
            className={input}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Số phiếu giao hàng của NCC, tình trạng kiện hàng..."
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={close}>
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={receiveMutation.isPending}
            className="bg-[#16866f] text-white hover:bg-[#0f705d]"
          >
            {receiveMutation.isPending
              ? "Đang nhập kho..."
              : "Xác nhận nhận hàng & Nhập kho"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function Detail({
  supplier,
  supplierLoading = false,
  supplierError,
  po,
  poLoading = false,
  poError,
  poSupplierName,
  poWarehouseName,
  variants,
  close
}: {
  supplier?: Supplier
  supplierLoading?: boolean
  supplierError?: string
  po?: PurchaseOrder
  poLoading?: boolean
  poError?: string
  poSupplierName?: string
  poWarehouseName?: string
  variants: CatalogVariant[]
  close: () => void
}) {
  const names = new Map(
    variants.map((x) => [x.variantId, `${x.name} (${x.skuCode})`])
  )
  return (
    <Modal
      title={supplier ? "Chi tiết nhà cung cấp" : "Chi tiết đơn mua"}
      close={close}
    >
      {!supplier && !po ? (
        poError || supplierError ? (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {poError ?? supplierError}
          </p>
        ) : poLoading || supplierLoading ? (
          <p role="status" className="p-8 text-center text-sm">
            {poLoading
              ? "Đang tải chi tiết đơn mua..."
              : "Đang tải thông tin nhà cung cấp..."}
          </p>
        ) : (
          <p role="alert" className="p-8 text-center text-sm text-slate-500">
            Không có dữ liệu đơn mua.
          </p>
        )
      ) : supplier ? (
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <p>
            <b>Mã:</b> {supplier.code}
          </p>
          <p>
            <b>Tên:</b> {supplier.name}
          </p>
          <p>
            <b>Điện thoại:</b> {supplier.phone ?? "—"}
          </p>
          <p>
            <b>Email:</b> {supplier.email ?? "—"}
          </p>
          <p>
            <b>Địa chỉ:</b> {supplier.address ?? "—"}
          </p>
          <p>
            <b>Trạng thái:</b> {labels[supplier.status]}
          </p>
        </div>
      ) : (
        <>
          <div className="mb-4 grid gap-2 text-sm sm:grid-cols-2">
            <p>
              <b>Mã:</b> {po!.code}
            </p>
            <p>
              <b>Trạng thái:</b> {labels[po!.status]}
            </p>
            <p>
              <b>Nhà cung cấp:</b> {poSupplierName ?? po!.supplierId}
            </p>
            <p>
              <b>Kho nhận:</b> {poWarehouseName ?? po!.warehouseId}
            </p>
            <p>
              <b>Tổng tiền:</b> {money(po!.totalAmount)}
            </p>
            <p>
              <b>Ngày tạo:</b> {date(po!.createdAt)}
            </p>
            <p>
              <b>Ngày dự kiến nhận:</b> {date(po!.expectedDate)}
            </p>
            <p className="sm:col-span-2">
              <b>Ghi chú:</b> {po!.note || "—"}
            </p>
          </div>
          <Table empty={!po!.items.length}>
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Đặt</th>
                  <th>Đã nhận</th>
                  <th>Còn lại</th>
                  <th>Đơn vị</th>
                  <th>Đơn giá</th>
                  <th>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {po!.items.map((x) => (
                  <tr key={x.id}>
                    <td>{names.get(x.skuId) ?? x.skuId}</td>
                    <td>{quantity(x.orderedQty)}</td>
                    <td>{quantity(x.receivedQty)}</td>
                    <td>{quantity(x.remainingQty)}</td>
                    <td className="whitespace-nowrap">{x.unitName || "—"}</td>
                    <td className="whitespace-nowrap">{money(x.unitCost)}</td>
                    <td className="whitespace-nowrap">
                      {money(Math.round(Number(x.orderedQty) * x.unitCost))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Table>
        </>
      )}
    </Modal>
  )
}

function Card({
  label,
  value,
  icon,
  accent,
  loading = false
}: {
  label: string
  value: string | number
  icon: React.ReactNode
  accent: string
  loading?: boolean
}) {
  return (
    <section className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_4px_18px_rgba(20,50,45,0.04)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(20,50,45,0.09)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          {loading ? (
            <div role="status" aria-label="Đang tải" className="mt-3">
              <Skeleton className="h-7 w-24" />
            </div>
          ) : (
            <p className="mt-2 truncate text-2xl font-bold tracking-tight text-[#163d36]">
              {value}
            </p>
          )}
        </div>
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${accent}`}
        >
          {icon}
        </span>
      </div>
    </section>
  )
}
function Tab({
  active,
  onClick,
  children
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm transition ${
        active
          ? "bg-[#e6f5ee] font-semibold text-[#16866f]"
          : "text-slate-500 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  )
}
function Table({
  empty,
  loading = false,
  children
}: {
  empty: boolean
  loading?: boolean
  children: React.ReactNode
}) {
  if (loading && empty) return <TableSkeleton rows={4} cols={6} className="rounded-none border-0 shadow-none" />
  return (
    <div className="inventory-table overflow-x-auto">
      {children}
      {empty && !loading && (
        <p className="p-10 text-center text-sm text-slate-500">
          Chưa có dữ liệu.
        </p>
      )}
    </div>
  )
}
function Modal({
  title,
  close,
  children
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  return (
    <div className="backdrop-blur-xs fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-[#163d36]/35 p-4 pt-14">
      <section className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-5 flex justify-between">
          <h2 className="text-lg font-semibold text-[#163d36]">{title}</h2>
          <button onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="text-xs font-medium text-slate-600">
      {label}
      {children}
    </label>
  )
}
function Actions({
  pending,
  close,
  label
}: {
  pending: boolean
  close: () => void
  label: string
}) {
  return (
    <div className="flex justify-end gap-2 border-t pt-4 sm:col-span-2">
      <Button type="button" variant="outline" onClick={close}>
        Hủy
      </Button>
      <Button
        type="submit"
        disabled={pending}
        className="bg-[#16866f] text-white hover:bg-[#0f705d]"
      >
        {pending ? "Đang lưu..." : label}
      </Button>
    </div>
  )
}
function apiError(e: unknown) {
  if (!axios.isAxiosError(e)) return "Không thể thực hiện thao tác."
  const d = e.response?.data as
    | { message?: string | string[]; errorCode?: string }
    | undefined
  return (
    (Array.isArray(d?.message) ? d.message.join(" ") : d?.message) ||
    d?.errorCode ||
    "Không thể thực hiện thao tác."
  )
}
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
