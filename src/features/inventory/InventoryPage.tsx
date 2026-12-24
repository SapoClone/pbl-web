import { Skeleton } from "@/components/ui/skeleton"
import { useEffect, useState } from "react"
import axios from "axios"
import { AlertTriangle, ArrowDownToLine, Banknote, Boxes, Download, Plus, PackageCheck, Sparkles, Truck } from "lucide-react"
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRouterState } from "@tanstack/react-router"
import { Button } from "@/components/ui/button"
import { listBranches } from "@/api/platform/branches"
import { listActiveVariants } from "@/api/catalog/variants"
import { listPurchaseOrders, listSuppliers, receivePurchaseOrder } from "@/api/inventory/procurement"
import {
  approveStockReceipt, approveStocktake, cancelStockIssue, cancelStockReceipt, cancelStocktake, cancelStockTransfer,
  createStockIssue, createStockReceipt, createStocktake, createStockTransfer, createWarehouse,
  dispatchStockTransfer, getStockBySku, getStockIssue, getStockReceipt, getStockSummary, getStocktake, getStockTransfer, getWarehouse,
  listLedgerEntries, listStockIssues, listStockReceipts,
  listStockMovements, listStocktakes, listStockThresholds, listStockTransfers, listWarehouses,
  postStockIssue, postStockReceipt, receiveStockTransfer, reconcileStocks,
  recordStocktakeCounts, rejectStockReceipt, submitStockReceipt, updateWarehouse, upsertStockThreshold,
  type StockIssue, type StockLevel, type StockReceipt, type StockThreshold, type Stocktake, type StockTransfer, type Warehouse
} from "@/api/inventory/stock"
import { exportWarehouseOverview, getWarehouseOverview } from "@/api/inventory/warehouse-overview"
import { storeDay } from "@/lib/storeDay"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { DashboardHeader } from "@/shared/dashboard/DashboardHeader"
import { SegmentedTabs } from "@/components/ui/micro-ux"
import { InventoryForm, StocktakeCountForm, type InventoryFormMode, type InventorySubmitValue } from "./InventoryForms"
import { DocumentTable, StockTable, WarehouseTable, tabs, type InventoryTab } from "./InventoryTables"
import { MovementTable, ReconciliationPanel, SkuStockModal, ThresholdForm, ThresholdTable, TransferReceiveForm } from "./InventoryAdvanced"
import { DocumentDetailModal, LedgerTable, QuickThresholdModal, ReceiptActionModal, WarehouseEditModal } from "./InventoryExtras"

const modeForTab: Partial<Record<InventoryTab, InventoryFormMode>> = { receipts: "receipt", issues: "issue", transfers: "transfer", stocktakes: "stocktake", warehouses: "warehouse" }
const createLabels: Partial<Record<InventoryTab, string>> = { receipts: "Tạo phiếu nhập", issues: "Tạo phiếu xuất", transfers: "Tạo phiếu chuyển", stocktakes: "Tạo phiếu kiểm", warehouses: "Thêm kho" }
const UNASSIGNED_WAREHOUSE_SCOPE = "unassigned-warehouses"
const EMPTY_STOCK_ROWS: StockLevel[] = []

const DEMO_BRANCH_LIST = [
  { id: "branch-q1", name: "Chi nhánh Quận 1 - Flagship", code: "CN-Q1" }
]

const DEMO_WAREHOUSES: Warehouse[] = [
  {
    id: "wh-q1",
    branchId: "branch-q1",
    code: "KHO-Q1",
    name: "Kho Bán Lẻ Chi Nhánh Q1",
    kind: "BRANCH",
    address: "77 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
    isDefault: true,
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "wh-tanbinh",
    branchId: null,
    code: "KHO-TB",
    name: "Kho Tổng Phân Phối Tân Bình",
    kind: "CENTRAL",
    address: "12 Hoàng Hoa Thám, Tân Bình, TP. Hồ Chí Minh",
    isDefault: false,
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z"
  }
]

const DEMO_STOCK_LEVELS: import("@/api/inventory/stock").StockLevel[] = [
  {
    branchId: "branch-q1",
    variantId: "var-01",
    name: "Áo Thun Cotton Compact 250gsm",
    variantLabel: "Đen / L",
    sku: "TSHIRT-BLK-L",
    barcode: "8935001234567",
    onHand: 120,
    reserved: 15,
    available: 105,
    inTransit: 20,
    avgUnitCost: 650000,
    valuationAmount: 78000000,
    minQuantity: 20,
    maxQuantity: null,
    level: "ok"
  },
  {
    branchId: "branch-q1",
    variantId: "var-02",
    name: "Quần Jean Slimfit Co Giãn Cao Cấp",
    variantLabel: "Xanh Đậm / 31",
    sku: "JEAN-SLIM-31",
    barcode: "8935001234581",
    onHand: 85,
    reserved: 8,
    available: 77,
    inTransit: 10,
    avgUnitCost: 850000,
    valuationAmount: 72250000,
    minQuantity: 15,
    maxQuantity: null,
    level: "ok"
  },
  {
    branchId: null,
    variantId: "var-03",
    name: "Bàn Phím Cơ Không Dây Tri-mode RGB",
    variantLabel: "White / Red Switch",
    sku: "KB-TRIMODE-RED",
    barcode: "8935001234604",
    onHand: 42,
    reserved: 5,
    available: 37,
    inTransit: 12,
    avgUnitCost: 1200000,
    valuationAmount: 50400000,
    minQuantity: 10,
    maxQuantity: null,
    level: "ok"
  },
  {
    branchId: null,
    variantId: "var-04",
    name: "Tai Nghe Chống Ồn Wireless ANC",
    variantLabel: "Bạc Titanium",
    sku: "HEADPHONE-ANC-SILVER",
    barcode: "8935001234628",
    onHand: 6,
    reserved: 4,
    available: 2,
    inTransit: 8,
    avgUnitCost: 2100000,
    valuationAmount: 12600000,
    minQuantity: 10,
    maxQuantity: null,
    level: "below_min"
  },
  {
    branchId: "branch-q1",
    variantId: "var-05",
    name: "Cốc Giữ Nhiệt Inox 316 750ml",
    variantLabel: "Xanh Rêu",
    sku: "MUG-316-GRN",
    barcode: "8935001234642",
    onHand: 0,
    reserved: 0,
    available: 0,
    inTransit: 0,
    avgUnitCost: 320000,
    valuationAmount: 0,
    minQuantity: 15,
    maxQuantity: null,
    level: "out_of_stock"
  }
]

const DEMO_STOCK_SUMMARY = {
  onHand: 253,
  reserved: 32,
  available: 221,
  inTransit: 30,
  belowMinCount: 1,
  outOfStockCount: 1,
  skuCount: 5,
  stockValue: 285400000,
  branchId: "branch-q1"
}

export function InventoryPage() {
  const queryClient = useQueryClient()
  const isDemo = Boolean(useStoreAuth((state) => state.tokens?.isDemo))
  const routeTab = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("tab") })
  const requestedTab = routeTab === "balances" ? "stock" : routeTab === "ledger" ? "movements" : routeTab
  const initialTab = tabs.some((item) => item.id === requestedTab) ? requestedTab as InventoryTab : "stock"
  const [tab, setTab] = useState<InventoryTab>(initialTab)
  const [branchId, setBranchId] = useState(isDemo ? "branch-q1" : "")
  const [warehouseBranchFilter, setWarehouseBranchFilter] = useState("all")
  const [showUnassignedWarehouses, setShowUnassignedWarehouses] = useState(false)
  const [warehouseId, setWarehouseId] = useState(isDemo ? "wh-q1" : "")
  const [formMode, setFormMode] = useState<InventoryFormMode | null>(null)
  const [counting, setCounting] = useState<Stocktake | null>(null)
  const [receiving, setReceiving] = useState<StockTransfer | null>(null)
  const [thresholdForm, setThresholdForm] = useState<null | "new" | StockThreshold>(null)
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null)
  const [selectedDocument, setSelectedDocument] = useState<StockReceipt | StockIssue | StockTransfer | Stocktake | null>(null)
  const [receiptAction, setReceiptAction] = useState<{ receipt: StockReceipt; action: "reject" | "cancel" } | null>(null)
  const [reconciliation, setReconciliation] = useState<Awaited<ReturnType<typeof reconcileStocks>>>()
  const [selectedSku, setSelectedSku] = useState("")
  const [quickThreshold, setQuickThreshold] = useState<StockLevel | null>(null)
  const [visibleStockRows, setVisibleStockRows] = useState<StockLevel[] | null>(null)
  const [actionError, setActionError] = useState("")
  const [pendingId, setPendingId] = useState("")

  useEffect(() => {
    if (requestedTab && tabs.some((item) => item.id === requestedTab)) {
      setTab(requestedTab as InventoryTab)
      setSelectedSku("")
    }
  }, [requestedTab, routeTab])

  const branches = useQuery({ queryKey: ["branches"], queryFn: listBranches, enabled: !isDemo })
  const branchList: Array<{ id: string; name: string; code: string }> = isDemo ? DEMO_BRANCH_LIST : (branches.data?.data ?? [])
  const selectedBranch = branchId || branchList[0]?.id || ""
  const isStockTab = tab === "stock"
  const isMovementTab = tab === "movements"
  const isThresholdTab = tab === "thresholds"
  const isReceiptTab = tab === "receipts"
  const isIssueTab = tab === "issues"
  const isTransferTab = tab === "transfers"
  const isStocktakeTab = tab === "stocktakes"
  const isWarehouseScopeTab = isStockTab || isMovementTab || isThresholdTab || isReceiptTab || isIssueTab || isTransferTab || isStocktakeTab

  const warehouses = useQuery({ queryKey: ["inventory-warehouses"], queryFn: () => listWarehouses(), enabled: !isDemo })
  const warehouseList = isDemo ? DEMO_WAREHOUSES : warehouses.data ?? []
  const filteredWarehouseList = warehouseBranchFilter === "all"
    ? warehouseList
    : warehouseList.filter((item) => warehouseBranchFilter === UNASSIGNED_WAREHOUSE_SCOPE
      ? item.branchId === null
      : item.branchId === warehouseBranchFilter)
  const selectedWarehouse = warehouseId || warehouseList.find((item) => item.isDefault)?.id || warehouseList[0]?.id || ""
  const activeWarehouses = warehouseList.filter((item) => item.status === "ACTIVE")
  const unassignedWarehouses = activeWarehouses.filter((item) => item.branchId === null && (item.kind === "CENTRAL" || item.kind === "QUARANTINE"))
  const isUnassignedScope = isWarehouseScopeTab && unassignedWarehouses.length > 0
    && (showUnassignedWarehouses || (branches.isSuccess && !selectedBranch))
  const overviewBranchId = isUnassignedScope ? null : selectedBranch
  const overviewWarehouses = useQuery({
    queryKey: ["inventory-warehouses", selectedBranch],
    queryFn: () => listWarehouses(selectedBranch),
    enabled: isWarehouseScopeTab && !isDemo && !isUnassignedScope && Boolean(selectedBranch)
  })
  const branchWarehouses = (isDemo ? DEMO_WAREHOUSES : overviewWarehouses.data ?? [])
    .filter((item) => item.status === "ACTIVE" && item.kind === "BRANCH" && item.branchId === selectedBranch)
  const stockWarehouseOptions = isUnassignedScope ? unassignedWarehouses : branchWarehouses
  const stockWarehouse = stockWarehouseOptions.find((item) => item.id === warehouseId)
    ?? stockWarehouseOptions.find((item) => item.isDefault)
    ?? stockWarehouseOptions[0]
  const selectedStockWarehouse = stockWarehouse?.id ?? ""
  const movementWarehouseOptions = isUnassignedScope ? unassignedWarehouses : branchWarehouses
  const movementWarehouse = movementWarehouseOptions.find((item) => item.id === warehouseId)
    ?? movementWarehouseOptions.find((item) => item.isDefault)
    ?? movementWarehouseOptions[0]
  const selectedMovementWarehouse = movementWarehouse?.id ?? ""
  const thresholdWarehouseOptions = isUnassignedScope ? unassignedWarehouses : branchWarehouses
  const thresholdWarehouse = thresholdWarehouseOptions.find((item) => item.id === warehouseId)
    ?? thresholdWarehouseOptions.find((item) => item.isDefault)
    ?? thresholdWarehouseOptions[0]
  const selectedThresholdWarehouse = thresholdWarehouse?.id ?? ""
  const receiptWarehouseOptions = isUnassignedScope ? unassignedWarehouses : branchWarehouses
  const receiptWarehouse = receiptWarehouseOptions.find((item) => item.id === warehouseId)
    ?? receiptWarehouseOptions.find((item) => item.isDefault)
    ?? receiptWarehouseOptions[0]
  const selectedReceiptWarehouse = receiptWarehouse?.id ?? ""
  const issueWarehouseOptions = isUnassignedScope ? unassignedWarehouses : branchWarehouses
  const issueWarehouse = issueWarehouseOptions.find((item) => item.id === warehouseId)
    ?? issueWarehouseOptions.find((item) => item.isDefault)
    ?? issueWarehouseOptions[0]
  const selectedIssueWarehouse = issueWarehouse?.id ?? ""
  const transferWarehouseOptions = isUnassignedScope ? unassignedWarehouses : branchWarehouses
  const transferWarehouse = transferWarehouseOptions.find((item) => item.id === warehouseId)
    ?? transferWarehouseOptions.find((item) => item.isDefault)
    ?? transferWarehouseOptions[0]
  const selectedTransferWarehouse = transferWarehouse?.id ?? ""
  const stocktakeWarehouseOptions = isUnassignedScope ? unassignedWarehouses : branchWarehouses
  const stocktakeWarehouse = stocktakeWarehouseOptions.find((item) => item.id === warehouseId)
    ?? stocktakeWarehouseOptions.find((item) => item.isDefault)
    ?? stocktakeWarehouseOptions[0]
  const selectedStocktakeWarehouse = stocktakeWarehouse?.id ?? ""
  const stockScopeReady = Boolean(selectedStockWarehouse)
  const stockWarehousesQuery = isUnassignedScope ? warehouses : overviewWarehouses
  const stockScopeLoading = isStockTab && !isDemo && (
    stockWarehousesQuery.isLoading || (!isUnassignedScope && branches.isLoading) || (!selectedBranch && warehouses.isLoading)
  )

  useEffect(() => { setVisibleStockRows(null); setQuickThreshold(null) }, [selectedStockWarehouse])

  const variants = useQuery({ queryKey: ["catalog-variants"], queryFn: listActiveVariants, enabled: !isDemo && !isStockTab })
  const stock = useQuery({
    queryKey: ["inventory-stock", "warehouse-overview", overviewBranchId, selectedStockWarehouse],
    queryFn: ({ signal }) => getWarehouseOverview(overviewBranchId, selectedStockWarehouse, signal),
    enabled: isStockTab && stockScopeReady && !isDemo
  })
  const summary = useQuery({
    queryKey: ["inventory-summary", selectedBranch],
    queryFn: () => getStockSummary(selectedBranch || undefined),
    enabled: !isDemo && !isStockTab && !isMovementTab && !isThresholdTab && !isReceiptTab && !isIssueTab && !isTransferTab && !isStocktakeTab && tab !== "reconcile"
  })
  const receipts = useQuery({ queryKey: ["stock-receipts", selectedReceiptWarehouse], queryFn: () => listStockReceipts(selectedReceiptWarehouse), enabled: isReceiptTab && Boolean(selectedReceiptWarehouse) && !isDemo })
  const receiptSuppliers = useQuery({ queryKey: ["inventory-receipt-suppliers"], queryFn: () => listSuppliers(), enabled: isReceiptTab && !isDemo })
  const receiptPurchaseOrders = useQuery({ queryKey: ["inventory-receipt-purchase-orders"], queryFn: () => listPurchaseOrders(), enabled: isReceiptTab && !isDemo })
  const issues = useQuery({ queryKey: ["stock-issues", selectedIssueWarehouse], queryFn: () => listStockIssues(selectedIssueWarehouse || undefined), enabled: isIssueTab && Boolean(selectedIssueWarehouse) && !isDemo })
  const transfers = useQuery({ queryKey: ["stock-transfers", selectedTransferWarehouse], queryFn: () => listStockTransfers(selectedTransferWarehouse || undefined), enabled: isTransferTab && Boolean(selectedTransferWarehouse) && !isDemo })
  const stocktakes = useQuery({ queryKey: ["stocktakes", selectedStocktakeWarehouse], queryFn: () => listStocktakes(selectedStocktakeWarehouse || undefined), enabled: isStocktakeTab && Boolean(selectedStocktakeWarehouse) && !isDemo })
  const movements = useQuery({ queryKey: ["stock-movements", selectedMovementWarehouse], queryFn: () => listStockMovements(selectedMovementWarehouse), enabled: isMovementTab && Boolean(selectedMovementWarehouse) && !isDemo })
  const ledger = useQuery({ queryKey: ["stock-ledger", selectedBranch], queryFn: () => listLedgerEntries({ branchId: selectedBranch || undefined }), enabled: tab === "ledger" && !isDemo })
  const thresholds = useQuery({ queryKey: ["stock-thresholds", selectedThresholdWarehouse], queryFn: () => listStockThresholds(selectedThresholdWarehouse), enabled: isThresholdTab && Boolean(selectedThresholdWarehouse) && !isDemo })
  const thresholdWarehouseQueries = useQueries({ queries: thresholdWarehouseOptions.map((item) => ({
    queryKey: ["stock-thresholds", item.id],
    queryFn: () => listStockThresholds(item.id),
    enabled: isThresholdTab && Boolean(thresholdForm) && !isDemo
  })) })
  const branchThresholds = thresholdWarehouseQueries.flatMap((query) => query.data ?? [])
  const skuStock = useQuery({ queryKey: ["inventory-stock", "sku-details", selectedSku], queryFn: () => getStockBySku(selectedSku), enabled: isStockTab && stockScopeReady && Boolean(selectedSku) && !isDemo })

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["inventory-stock"] }), queryClient.invalidateQueries({ queryKey: ["inventory-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["inventory-warehouses"] }), queryClient.invalidateQueries({ queryKey: ["stock-receipts"] }),
      queryClient.invalidateQueries({ queryKey: ["inventory-receipt-purchase-orders"] }), queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }),
      queryClient.invalidateQueries({ queryKey: ["stock-issues"] }), queryClient.invalidateQueries({ queryKey: ["stock-transfers"] }),
      queryClient.invalidateQueries({ queryKey: ["stocktakes"] }),
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] }), queryClient.invalidateQueries({ queryKey: ["stock-ledger"] }), queryClient.invalidateQueries({ queryKey: ["stock-thresholds"] })
    ])
  }

  const createMutation = useMutation({
    mutationFn: async (value: InventorySubmitValue) => {
      const items = value.items && value.items.length > 0 ? value.items : [{ skuId: value.skuId!, qty: value.qty!, unitCost: value.unitCost }]
      if (formMode === "receipt") {
        if (value.sourceType === "PURCHASE_ORDER") return receivePurchaseOrder(value.purchaseOrderId!, { items, note: value.note })
        return createStockReceipt({
          warehouseId: value.warehouseId!,
          code: value.code,
          sourceType: value.sourceType,
          supplierId: value.supplierId,
          note: value.note,
          autoPost: value.autoPost,
          items
        })
      }
      if (formMode === "issue") return createStockIssue({ warehouseId: value.warehouseId!, reasonCode: value.reasonCode!, note: value.note, autoPost: value.autoPost, items: items.map(({ skuId, qty }) => ({ skuId, qty })) })
      if (formMode === "transfer") return createStockTransfer({ fromWarehouseId: value.fromWarehouseId!, toWarehouseId: value.toWarehouseId!, note: value.note, items: items.map(({ skuId, qty }) => ({ skuId, qty })) })
      if (formMode === "stocktake") return createStocktake({ warehouseId: value.warehouseId!, note: value.note, ...(value.skuIds?.length ? { skuIds: value.skuIds } : value.skuId ? { skuIds: [value.skuId] } : {}) })
      return createWarehouse({ code: value.code!, name: value.name!, kind: value.kind!, branchId: value.branchId, isDefault: value.isDefault, address: value.address })
    },
    onSuccess: async () => { setFormMode(null); setActionError(""); await refresh() },
    onError: (error) => setActionError(apiError(error))
  })

  const countMutation = useMutation({
    mutationFn: (counts: Array<{ skuId: string; countedQty: string; reason?: string }>) => recordStocktakeCounts(counting!.id, counts),
    onSuccess: async () => { setCounting(null); setActionError(""); await refresh() },
    onError: (error) => setActionError(apiError(error))
  })

  const thresholdMutation = useMutation({
    mutationFn: async (value: { skuId: string; minQty: string; maxQty?: string | null; applyToAll: boolean }) => {
      const targets = value.applyToAll && !isUnassignedScope ? branchWarehouses : thresholdWarehouse ? [thresholdWarehouse] : []
      if (targets.length === 0) throw new Error("Chi nhánh hiện tại chưa có kho đang hoạt động.")
      return Promise.all(targets.map((item) => upsertStockThreshold({ warehouseId: item.id, skuId: value.skuId, minQty: value.minQty, maxQty: value.maxQty })))
    },
    onSuccess: async () => { setThresholdForm(null); setActionError(""); await refresh() },
    onError: (error) => setActionError(apiError(error))
  })
  const quickThresholdMutation = useMutation({
    mutationFn: (value: { minQty: string; maxQty: string | null }) => upsertStockThreshold({ warehouseId: selectedStockWarehouse, skuId: quickThreshold!.variantId, ...value }),
    onSuccess: async () => { setQuickThreshold(null); setActionError(""); await refresh() },
    onError: (error) => setActionError(apiError(error))
  })
  const warehouseMutation = useMutation({ mutationFn: (value: Partial<Pick<Warehouse, "name" | "kind" | "branchId" | "isDefault" | "address" | "status">>) => updateWarehouse(editingWarehouse!.id, value), onSuccess: async () => { setEditingWarehouse(null); setActionError(""); await refresh() }, onError: (error) => setActionError(apiError(error)) })
  const receiveMutation = useMutation({ mutationFn: (value: Parameters<typeof receiveStockTransfer>[1]) => receiveStockTransfer(receiving!.id, value), onSuccess: async () => { setReceiving(null); setActionError(""); await refresh() }, onError: (error) => setActionError(apiError(error)) })
  const reconcileMutation = useMutation({ mutationFn: reconcileStocks, onSuccess: setReconciliation, onError: (error) => setActionError(apiError(error)) })

  const runAction = async (action: string, item: StockReceipt | StockIssue | StockTransfer | Stocktake) => {
    if (action === "count") { setCounting(item as Stocktake); setActionError(""); return }
    if (tab === "receipts" && (action === "reject" || action === "cancel")) {
      setActionError("")
      setReceiptAction({ receipt: item as StockReceipt, action })
      return
    }
    setPendingId(item.id); setActionError("")
    try {
      if (action === "view") {
        const detail = tab === "receipts" ? await getStockReceipt(item.id) : tab === "issues" ? await getStockIssue(item.id) : tab === "transfers" ? await getStockTransfer(item.id) : await getStocktake(item.id)
        setSelectedDocument(detail)
        return
      }
      if (tab === "receipts") {
        if (action === "post") await postStockReceipt(item.id)
        else if (action === "submit") await submitStockReceipt(item.id)
        else if (action === "approve") await approveStockReceipt(item.id)
        else if (action === "reject") await rejectStockReceipt(item.id)
        else await cancelStockReceipt(item.id)
      }
      if (tab === "issues") await (action === "post" ? postStockIssue(item.id) : cancelStockIssue(item.id))
      if (tab === "transfers") {
        if (action === "receive") { setReceiving(item as StockTransfer); return }
        await (action === "dispatch" ? dispatchStockTransfer(item.id) : cancelStockTransfer(item.id))
      }
      if (tab === "stocktakes") await (action === "approve" ? approveStocktake(item.id) : cancelStocktake(item.id))
      await refresh()
    } catch (error) { setActionError(apiError(error)) } finally { setPendingId("") }
  }

  const confirmReceiptAction = async (reason?: string) => {
    if (!receiptAction) return
    setPendingId(receiptAction.receipt.id)
    setActionError("")
    try {
      if (receiptAction.action === "reject") await rejectStockReceipt(receiptAction.receipt.id, reason)
      else await cancelStockReceipt(receiptAction.receipt.id)
      setReceiptAction(null)
      await refresh()
    } catch (error) {
      setActionError(apiError(error))
    } finally {
      setPendingId("")
    }
  }

  const demoStock = isDemo ? DEMO_STOCK_LEVELS.filter((item) => item.branchId === overviewBranchId) : []
  const demoMetrics = isStockTab ? {
    onHand: demoStock.reduce((total, item) => total + item.onHand, 0),
    reserved: demoStock.reduce((total, item) => total + item.reserved, 0),
    available: demoStock.reduce((total, item) => total + item.available, 0),
    inTransit: demoStock.reduce((total, item) => total + (item.inTransit ?? 0), 0),
    belowMinCount: demoStock.filter((item) => item.level === "below_min").length,
    outOfStockCount: demoStock.filter((item) => item.level === "out_of_stock").length,
    stockValue: demoStock.reduce((total, item) => total + (item.valuationAmount ?? 0), 0)
  } : DEMO_STOCK_SUMMARY
  const stockSummary = isStockTab ? stock.data?.summary : summary.data
  const metrics = isDemo ? demoMetrics : stockSummary ?? { onHand: 0, reserved: 0, available: 0, inTransit: 0, belowMinCount: 0, outOfStockCount: 0, stockValue: 0 }
  const summaryLoading = stockScopeLoading || (!isDemo && !isMovementTab && !isThresholdTab && (isStockTab ? stock.isLoading : summary.isLoading))
  const showMetrics = tab !== "reconcile" && tab !== "warehouses" && !isMovementTab && !isThresholdTab && !isReceiptTab && !isIssueTab && !isTransferTab && !isStocktakeTab && (!isStockTab || summaryLoading || (stockScopeReady && (isDemo || Boolean(stockSummary))))
  const viewQueries = isStockTab ? [warehouses, stockWarehousesQuery, stock] : isMovementTab ? [overviewWarehouses, variants, movements] : isThresholdTab ? [overviewWarehouses, variants, thresholds] : isIssueTab ? [overviewWarehouses, variants, issues] : isTransferTab ? [overviewWarehouses, warehouses, variants, transfers] : isStocktakeTab ? [overviewWarehouses, variants, stocktakes] : [warehouses, variants, summary]
  const loadingError = !isDemo && [branches, ...viewQueries].some((query) => query.isError)
  const docs = tab === "receipts" ? receipts.data ?? [] : tab === "issues" ? issues.data ?? [] : tab === "transfers" ? transfers.data ?? [] : stocktakes.data ?? []

  const editWarehouse = async (warehouse: Warehouse) => {
    setActionError("")
    try { setEditingWarehouse(await getWarehouse(warehouse.id)) } catch (error) { setActionError(apiError(error)) }
  }

  const downloadStock = () => {
    if (!stock.data) return
    setActionError("")
    const branch = isUnassignedScope ? undefined : branchList.find((item) => item.id === selectedBranch)
    const exportedRows = visibleStockRows ?? stock.data.rows
    const warehouseCode = stockWarehouse?.code ?? selectedStockWarehouse
    try {
      downloadBlob(exportWarehouseOverview({
        branchId: overviewBranchId,
        branchCode: branch?.code ?? "",
        branchName: branch?.name ?? "Kho trung tâm / cách ly",
        warehouseId: selectedStockWarehouse,
        warehouseCode,
        warehouseName: stockWarehouse?.name ?? selectedStockWarehouse
      }, exportedRows), `ton-kho-${warehouseCode}-${storeDay()}.csv`)
    } catch (error) { setActionError(apiError(error)) }
  }

  return <main className="mx-auto max-w-[1520px] py-7">
    <DashboardHeader section="inventory" />
    {isDemo && (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#16866f]/20 bg-[#e6f5ee]/40 px-4 py-3 text-xs text-[#163d36]">
        <span className="flex items-center gap-2">
          <Sparkles size={16} className="text-[#16866f]" />
          <span>Đang hiển thị dữ liệu minh họa cho Chi nhánh Quận 1 và Kho Tổng Tân Bình.</span>
        </span>
        <span className="rounded-md bg-[#16866f]/10 px-2.5 py-1 font-semibold text-[#16866f]">Trải nghiệm Demo</span>
      </div>
    )}

    {/* In-page Horizontal Scrollable SegmentedTabs */}
    <div className="mb-5">
      <SegmentedTabs
        tabs={tabs.map((t) => ({ value: t.id, label: t.label }))}
        value={tab}
        onChange={(next) => { setTab(next); setSelectedSku("") }}
        ariaLabel="Phân hệ quản lý kho"
      />
    </div>

    {tab === "warehouses" ? <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)] backdrop-blur-sm">
      <label className="text-xs font-semibold text-slate-500">
        Lọc kho theo chi nhánh
        <div className="mt-1 flex items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 focus-within:border-[#16866f] focus-within:bg-white">
          <select
            aria-label="Lọc kho theo chi nhánh"
            value={warehouseBranchFilter}
            onChange={(event) => setWarehouseBranchFilter(event.target.value)}
            className="min-w-48 bg-transparent text-xs font-semibold text-[#163d36] outline-none"
          >
            <option value="all">Tất cả chi nhánh</option>
            {branchList.map((item) => (
              <option key={item.id} value={item.id}>{item.name} ({item.code})</option>
            ))}
            {warehouseList.some((item) => item.branchId === null) && (
              <option value={UNASSIGNED_WAREHOUSE_SCOPE}>Kho trung tâm / cách ly</option>
            )}
          </select>
        </div>
      </label>
      <button
        type="button"
        onClick={() => {
          setFormMode("warehouse")
          setActionError("")
          createMutation.reset()
        }}
        disabled={isDemo}
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#16866f] to-[#126b58] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(22,134,111,0.25)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_16px_rgba(22,134,111,0.35)] active:scale-[0.98] disabled:opacity-50"
      >
        <Plus size={15} strokeWidth={2.5} />
        Thêm kho
      </button>
    </div> : tab !== "reconcile" && <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04)] backdrop-blur-sm">
      <div className="flex flex-wrap items-center gap-4">
        <label className="text-xs font-semibold text-slate-500">
          Chi nhánh
          <div className="mt-1 flex items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 focus-within:border-[#16866f] focus-within:bg-white">
            <select
              value={isUnassignedScope ? UNASSIGNED_WAREHOUSE_SCOPE : selectedBranch}
              onChange={(event) => {
                const value = event.target.value
                setShowUnassignedWarehouses(value === UNASSIGNED_WAREHOUSE_SCOPE)
                if (value !== UNASSIGNED_WAREHOUSE_SCOPE) setBranchId(value)
                setSelectedSku("")
              }}
              className="min-w-48 bg-transparent text-xs font-semibold text-[#163d36] outline-none"
            >
              <option value="">{!isDemo && branches.isLoading ? "Đang tải chi nhánh..." : "Chọn chi nhánh"}</option>
              {branchList.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
              {isWarehouseScopeTab && unassignedWarehouses.length > 0 && <option value={UNASSIGNED_WAREHOUSE_SCOPE}>Kho trung tâm / cách ly</option>}
            </select>
          </div>
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Kho thao tác
          <div className="mt-1 flex items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 focus-within:border-[#16866f] focus-within:bg-white">
            <select
              value={isStockTab ? selectedStockWarehouse : isMovementTab ? selectedMovementWarehouse : isThresholdTab ? selectedThresholdWarehouse : isReceiptTab ? selectedReceiptWarehouse : isIssueTab ? selectedIssueWarehouse : isTransferTab ? selectedTransferWarehouse : isStocktakeTab ? selectedStocktakeWarehouse : selectedWarehouse}
              disabled={(isStockTab && stockWarehouseOptions.length === 0) || (isMovementTab && movementWarehouseOptions.length === 0) || (isThresholdTab && thresholdWarehouseOptions.length === 0) || (isReceiptTab && receiptWarehouseOptions.length === 0) || (isIssueTab && issueWarehouseOptions.length === 0) || (isTransferTab && transferWarehouseOptions.length === 0) || (isStocktakeTab && stocktakeWarehouseOptions.length === 0)}
              onChange={(event) => { setWarehouseId(event.target.value); setSelectedSku("") }}
              className="min-w-48 bg-transparent text-xs font-semibold text-[#163d36] outline-none"
            >
              <option value="" disabled={isWarehouseScopeTab}>{!isDemo && (isWarehouseScopeTab ? (isUnassignedScope ? warehouses.isLoading : overviewWarehouses.isLoading) : warehouses.isLoading) ? "Đang tải kho..." : "Chọn kho"}</option>
              {(isStockTab ? stockWarehouseOptions : isMovementTab ? movementWarehouseOptions : isThresholdTab ? thresholdWarehouseOptions : isReceiptTab ? receiptWarehouseOptions : isIssueTab ? issueWarehouseOptions : isTransferTab ? transferWarehouseOptions : isStocktakeTab ? stocktakeWarehouseOptions : activeWarehouses).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </div>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {tab === "stock" && (
          <Button
            variant="outline"
            onClick={downloadStock}
            disabled={isDemo || !stock.data}
            className="shadow-2xs gap-2 rounded-xl border-slate-200/90 text-xs hover:bg-slate-50"
          >
            <Download size={15} /> Xuất tồn kho
          </Button>
        )}
        {tab !== "stock" && createLabels[tab] && (
          <button
            type="button"
            onClick={() => {
              setFormMode(modeForTab[tab]!)
              setActionError("")
              createMutation.reset()
            }}
            disabled={isDemo || (isReceiptTab && !selectedReceiptWarehouse) || (isIssueTab && !selectedIssueWarehouse) || (isTransferTab && !selectedTransferWarehouse) || (isStocktakeTab && !selectedStocktakeWarehouse)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#16866f] to-[#126b58] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(22,134,111,0.25)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_16px_rgba(22,134,111,0.35)] active:scale-[0.98] disabled:opacity-50"
          >
            <Plus size={15} strokeWidth={2.5} />
            {createLabels[tab]}
          </button>
        )}
      </div>
    </div>}

    {showMetrics && <div className={`mb-6 grid gap-4 sm:grid-cols-2 ${isStockTab ? "lg:grid-cols-3 xl:grid-cols-6" : "lg:grid-cols-4"}`}>
      <Metric label="Tồn thực tế" value={metrics.onHand} icon={Boxes} loading={summaryLoading} />
      <Metric label="Đang giữ cho đơn" value={metrics.reserved} icon={PackageCheck} loading={summaryLoading} />
      <Metric label="Tồn khả dụng" value={metrics.available} icon={ArrowDownToLine} loading={summaryLoading} />
      {isStockTab && <Metric label="Hàng đang chuyển" value={metrics.inTransit ?? 0} icon={Truck} loading={summaryLoading} />}
      {isStockTab && <Metric label="Tổng giá trị tồn" value={metrics.stockValue} icon={Banknote} format="currency" loading={summaryLoading} />}
      <Metric label="Sản phẩm cần chú ý" value={metrics.belowMinCount + metrics.outOfStockCount} icon={AlertTriangle} warning loading={summaryLoading} />
    </div>}

    {loadingError && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">Không thể tải đầy đủ dữ liệu từ KrakenD.</p>}
    {actionError && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{actionError}</p>}

    {isStockTab && !stockScopeLoading && !stockScopeReady && !loadingError && (
      <p role="status" className="rounded-2xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600">
        {selectedBranch ? "Chi nhánh này chưa có kho đang hoạt động." : "Không có chi nhánh để xem tồn kho."}
      </p>
    )}
    {isStockTab && stockScopeReady && <>
      <StockTable
        rows={isDemo ? demoStock : stock.data?.rows ?? EMPTY_STOCK_ROWS}
        loading={stock.isLoading}
        onSelectSku={isDemo ? undefined : setSelectedSku}
        onEditThreshold={isDemo ? undefined : (row) => { setActionError(""); quickThresholdMutation.reset(); setQuickThreshold(row) }}
        onVisibleRowsChange={setVisibleStockRows}
      />
    </>}
    {isMovementTab && !overviewWarehouses.isLoading && !selectedMovementWarehouse && !loadingError && (
      <p role="status" className="rounded-2xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600">
        {selectedBranch ? "Chi nhánh này chưa có kho đang hoạt động." : "Không có chi nhánh để xem biến động kho."}
      </p>
    )}
    {tab === "ledger" && <LedgerTable rows={ledger.data?.data ?? []} variants={variants.data ?? []} branches={branches.data?.data ?? []} />}
    {isMovementTab && selectedMovementWarehouse && <MovementTable key={selectedMovementWarehouse} rows={movements.data?.data ?? []} variants={variants.data ?? []} />}
    {isThresholdTab && <><div className="mb-3 flex justify-end"><Button onClick={() => setThresholdForm("new")} disabled={isDemo || !selectedThresholdWarehouse} className="gap-2 bg-[#16866f] text-white"><Plus size={16} />Thêm định mức</Button></div>{!overviewWarehouses.isLoading && !selectedThresholdWarehouse && !loadingError ? <p role="status" className="rounded-2xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600">{selectedBranch ? "Chi nhánh này chưa có kho đang hoạt động." : "Không có chi nhánh để xem định mức."}</p> : selectedThresholdWarehouse && <ThresholdTable rows={thresholds.data ?? []} variants={variants.data ?? []} warehouses={thresholdWarehouseOptions} onEdit={setThresholdForm} />}</>}
    {tab === "reconcile" && <ReconciliationPanel report={reconciliation} pending={reconcileMutation.isPending} warehouses={warehouseList} variants={variants.data ?? []} onRun={() => reconcileMutation.mutate()} />}
    {tab === "warehouses" && <WarehouseTable rows={filteredWarehouseList} loading={warehouses.isLoading} onEdit={editWarehouse} />}
    {["receipts", "issues", "transfers", "stocktakes"].includes(tab) && <DocumentTable type={tab === "receipts" ? "receipt" : tab === "issues" ? "issue" : tab === "transfers" ? "transfer" : "stocktake"} rows={docs} warehouses={warehouses.data ?? []} variants={variants.data ?? []} pendingId={pendingId} loading={[receipts, issues, transfers, stocktakes].some((q) => q.isLoading)} onAction={runAction} />}

    {formMode && <InventoryForm mode={formMode} warehouses={formMode === "receipt" ? receiptWarehouseOptions : formMode === "issue" ? issueWarehouseOptions : formMode === "transfer" ? transferWarehouseOptions : formMode === "stocktake" ? stocktakeWarehouseOptions : warehouses.data ?? []} destinationWarehouseOptions={formMode === "transfer" ? warehouseList : undefined} initialWarehouseId={formMode === "receipt" ? selectedReceiptWarehouse : formMode === "issue" ? selectedIssueWarehouse : formMode === "transfer" ? selectedTransferWarehouse : formMode === "stocktake" ? selectedStocktakeWarehouse : undefined} variants={variants.data ?? []} variantsStatus={variants.status} branches={branches.data?.data ?? []} suppliers={receiptSuppliers.data ?? []} purchaseOrders={receiptPurchaseOrders.data ?? []} isPending={createMutation.isPending} error={createMutation.isError ? actionError : ""} onClose={() => setFormMode(null)} onSubmit={async (value) => { await createMutation.mutateAsync(value) }} />}
    {counting && <StocktakeCountForm stocktake={counting} variants={variants.data ?? []} isPending={countMutation.isPending} error={countMutation.isError ? actionError : ""} onClose={() => setCounting(null)} onSubmit={async (counts) => { await countMutation.mutateAsync(counts) }} />}
    {receiving && <TransferReceiveForm transfer={receiving} variants={variants.data ?? []} pending={receiveMutation.isPending} error={receiveMutation.isError ? actionError : ""} onClose={() => setReceiving(null)} onSubmit={async (value) => { await receiveMutation.mutateAsync(value) }} />}
    {thresholdForm && thresholdWarehouse && <ThresholdForm branchName={isUnassignedScope ? "Kho trung tâm / cách ly" : branchList.find((item) => item.id === selectedBranch)?.name ?? selectedBranch} warehouse={thresholdWarehouse} branchWarehouses={thresholdWarehouseOptions} allowApplyToAll={!isUnassignedScope} existingThresholds={branchThresholds} checkingExisting={thresholdWarehouseQueries.some((query) => query.isLoading)} variants={variants.data ?? []} initial={thresholdForm === "new" ? null : thresholdForm} pending={thresholdMutation.isPending} error={thresholdMutation.isError ? actionError : ""} onClose={() => setThresholdForm(null)} onSubmit={async (value) => { await thresholdMutation.mutateAsync(value) }} />}
    {quickThreshold && <QuickThresholdModal key={`${selectedStockWarehouse}:${quickThreshold.variantId}`} row={quickThreshold} pending={quickThresholdMutation.isPending} error={quickThresholdMutation.isError ? actionError : ""} onClose={() => setQuickThreshold(null)} onSubmit={(value) => quickThresholdMutation.mutate(value)} />}
    {editingWarehouse && <WarehouseEditModal warehouse={editingWarehouse} branches={branches.data?.data ?? []} pending={warehouseMutation.isPending} error={warehouseMutation.isError ? actionError : ""} onClose={() => setEditingWarehouse(null)} onSubmit={(value) => warehouseMutation.mutate(value)} />}
    {selectedDocument && <DocumentDetailModal document={selectedDocument} warehouses={warehouses.data ?? []} variants={variants.data ?? []} onClose={() => setSelectedDocument(null)} />}
    {receiptAction && <ReceiptActionModal receipt={receiptAction.receipt} action={receiptAction.action} pending={pendingId === receiptAction.receipt.id} error={actionError} onClose={() => { setReceiptAction(null); setActionError("") }} onConfirm={confirmReceiptAction} />}
    {isStockTab && stockScopeReady && selectedSku && <SkuStockModal
      data={skuStock.data}
      selectedWarehouseId={selectedStockWarehouse}
      selectedWarehouseName={stockWarehouse?.name}
      loading={skuStock.isLoading}
      error={skuStock.isError ? apiError(skuStock.error) : undefined}
      onClose={() => setSelectedSku("")}
    />}
  </main>
}

function Metric({
  label,
  value,
  icon: Icon,
  warning = false,
  format = "quantity",
  loading = false
}: {
  label: string
  value: number
  icon: typeof Boxes
  warning?: boolean
  format?: "quantity" | "currency"
  loading?: boolean
}) {
  return (
    <section className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-[0_4px_20px_-4px_rgba(20,50,45,0.04),0_12px_28px_-8px_rgba(20,50,45,0.05)] backdrop-blur-sm transition-all duration-300 hover:border-[#16866f]/30 hover:shadow-[0_8px_30px_-4px_rgba(20,50,45,0.08)]">
      <div className="flex items-start justify-between">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <div
          className={`shadow-2xs flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            warning
              ? "border border-amber-200/50 bg-amber-50 text-amber-600"
              : "border border-[#16866f]/20 bg-[#e6f5ee] text-[#16866f]"
          }`}
        >
          <Icon size={18} />
        </div>
      </div>
      {loading ? (
        <div role="status" aria-label="Đang tải" className="mt-3.5">
          <Skeleton className="h-8 w-28" />
        </div>
      ) : (
        <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-[#163d36] sm:text-3xl">
          {value.toLocaleString("vi-VN", { maximumFractionDigits: format === "currency" ? 0 : 3 })}{format === "currency" ? " ₫" : ""}
        </p>
      )}
    </section>
  )
}

function apiError(error: unknown) {
  if (!axios.isAxiosError(error)) return "Không thể thực hiện thao tác."
  const data = error.response?.data as { message?: string | string[]; errorCode?: string } | undefined
  const message = Array.isArray(data?.message) ? data.message.join(" ") : data?.message
  return message || data?.errorCode || "Không thể thực hiện thao tác. Hãy kiểm tra quyền tài khoản và trạng thái phiếu."
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
