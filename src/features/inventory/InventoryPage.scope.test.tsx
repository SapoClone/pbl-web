import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { gatewayClient } from "@/api/axios"
import { listActiveVariants, type CatalogVariant } from "@/api/catalog/variants"
import { listBranches, type Branch } from "@/api/platform/branches"
import type { Warehouse, WarehouseStock } from "@/api/inventory/stock"
import { InventoryPage } from "./InventoryPage"

const route = vi.hoisted(() => ({ tab: "stock" }))
vi.mock("@tanstack/react-router", () => ({ useRouterState: () => route.tab }))
vi.mock("@/api/axios", () => ({ gatewayClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))
vi.mock("@/api/catalog/variants", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/api/catalog/variants")>(),
  listActiveVariants: vi.fn()
}))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn() }))

const branch = (id: string): Branch => ({
  id, name: id, code: id, address: null, phone: null, isWarehouse: true, status: "active", createdAt: ""
})

const warehouse = (id: string, branchId: string, isDefault: boolean, status: Warehouse["status"] = "ACTIVE"): Warehouse => ({
  id, branchId, isDefault, status, kind: "BRANCH", name: id, code: id, address: null, createdAt: "", updatedAt: ""
})

const balance = (warehouseId: string, skuId: string, onHand: number, reserved = 0): WarehouseStock => ({
  id: `${warehouseId}-${skuId}`, warehouseId, skuId, warehouseCode: warehouseId, warehouseName: warehouseId,
  onHandQty: String(onHand), reservedQty: String(reserved), availableQty: String(onHand - reserved), inTransitQty: "0",
  avgUnitCost: 10, valuationAmount: onHand * 10, version: 1, minQty: null, maxQty: null, belowThreshold: false, updatedAt: ""
})

const variant = (id: string, skuCode: string, name: string): CatalogVariant => ({
  variantId: id, productId: `product-${id}`, name, skuCode, label: null, barcode: null, price: 10, status: "active"
})

const withParams = (params: Record<string, unknown>) => expect.objectContaining({ params: expect.objectContaining(params) })

describe("Tổng quan tồn kho", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    route.tab = "stock"
  })
  afterEach(cleanup)

  it("filters the warehouse directory by branch and hides stock controls and metrics", async () => {
    route.tab = "warehouses"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B")] })
    vi.mocked(listActiveVariants).mockResolvedValue([])
    const rows: Warehouse[] = [
      warehouse("A1", "A", true),
      warehouse("B1", "B", true),
      { ...warehouse("CENTRAL", "", false), branchId: null, kind: "CENTRAL" }
    ]
    vi.mocked(gatewayClient.get).mockImplementation(async (url) => {
      if (url.endsWith("/warehouses")) return { data: rows } as never
      return { data: {} } as never
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    await screen.findByRole("row", { name: /A1/ })
    const branchFilter = screen.getByRole<HTMLSelectElement>("combobox", { name: "Lọc kho theo chi nhánh" })
    expect(screen.queryByRole("combobox", { name: /Kho thao tác/ })).toBeNull()
    expect(screen.queryByText("Tồn thực tế")).toBeNull()

    fireEvent.change(branchFilter, { target: { value: "B" } })
    expect(await screen.findByRole("row", { name: /B1/ })).toBeVisible()
    expect(screen.queryByRole("row", { name: /A1/ })).toBeNull()

    fireEvent.change(branchFilter, { target: { value: "unassigned-warehouses" } })
    expect(await screen.findByRole("row", { name: /CENTRAL/ })).toBeVisible()
    expect(screen.queryByRole("row", { name: /B1/ })).toBeNull()
  })

  it("creates branch warehouses with an active branch and normalized code", async () => {
    route.tab = "warehouses"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), { ...branch("OLD"), status: "inactive" }] })
    vi.mocked(listActiveVariants).mockResolvedValue([])
    vi.mocked(gatewayClient.get).mockImplementation(async (url) => {
      if (url.endsWith("/warehouses")) return { data: [warehouse("A1", "A", true)] } as never
      return { data: {} } as never
    })
    const post = vi.mocked(gatewayClient.post)
    post.mockResolvedValue({ data: {} } as never)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    fireEvent.click(await screen.findByRole("button", { name: "Thêm kho" }))
    fireEvent.change(screen.getByLabelText("Mã kho *"), { target: { value: " wh-new " } })
    fireEvent.change(screen.getByLabelText("Tên kho *"), { target: { value: "Kho mới" } })
    const branchSelect = screen.getByLabelText("Chi nhánh *")
    expect(within(branchSelect).queryByRole("option", { name: "OLD" })).toBeNull()
    fireEvent.change(branchSelect, { target: { value: "A" } })
    fireEvent.click(screen.getByRole("button", { name: "Tạo kho" }))

    await waitFor(() => expect(post).toHaveBeenCalledWith(
      "/inventory/api/v1/warehouses",
      expect.objectContaining({ code: "WH-NEW", name: "Kho mới", kind: "BRANCH", branchId: "A" })
    ))

    fireEvent.click(await screen.findByRole("button", { name: "Thêm kho" }))
    fireEvent.change(screen.getByLabelText("Mã kho *"), { target: { value: "WH-CENTRAL" } })
    fireEvent.change(screen.getByLabelText("Tên kho *"), { target: { value: "Kho trung tâm" } })
    fireEvent.change(screen.getByLabelText("Loại kho"), { target: { value: "CENTRAL" } })
    expect(screen.queryByLabelText("Chi nhánh *")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Tạo kho" }))

    await waitFor(() => expect(post).toHaveBeenLastCalledWith(
      "/inventory/api/v1/warehouses",
      expect.objectContaining({ code: "WH-CENTRAL", name: "Kho trung tâm", kind: "CENTRAL", branchId: null })
    ))
  })

  it("uses the selected warehouse for balances, metrics and CSV and opens cross-warehouse SKU details", async () => {
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B"), branch("C")] })
    vi.mocked(listActiveVariants).mockResolvedValue([])

    const warehouses = [
      warehouse("A2", "A", false), warehouse("A1", "A", true),
      { ...warehouse("A-QUARANTINE", "A", false), kind: "QUARANTINE" as const },
      warehouse("B0", "B", true, "INACTIVE"), warehouse("B1", "B", false), warehouse("C1", "C", true, "INACTIVE")
    ]
    const fillers = Array.from({ length: 99 }, (_, index) => variant(`extra-${index}`, `EXTRA-${index}`, `Dòng thêm ${index}`))
    const mainVariant = variant("sku1", "SKU1", "Sản phẩm chung")
    const lastVariant = variant("sku2", "SKU-LAST", "Sản phẩm trang hai")
    const thresholdVariant = variant("sku3", "SKU-MIN", "Sản phẩm chỉ có định mức")
    const branchBVariant = variant("sku4", "SKU-B", "Sản phẩm B1")
    const variants = new Map([mainVariant, lastVariant, thresholdVariant, branchBVariant, ...fillers].map((row) => [row.variantId, row]))
    const a2Stock = { ...balance("A2", "sku1", 23, 1), inTransitQty: "6", avgUnitCost: 37, valuationAmount: 851 }
    const balances: Record<string, WarehouseStock[]> = {
      A1: [balance("A1", "sku1", 11, 1)],
      A2: [a2Stock, ...fillers.map((row) => balance("A2", row.variantId, 1)), balance("A2", "sku2", 7)],
      B1: [balance("B1", "sku4", 35, 1)]
    }
    const get = vi.mocked(gatewayClient.get)
    const put = vi.mocked(gatewayClient.put)
    put.mockResolvedValue({ data: {} } as never)
    get.mockImplementation(async (url, config) => {
      const { branchId, warehouseId, skuId, ids, page = 1, limit = 100 } = config?.params ?? {}
      if (url.endsWith("/warehouses")) {
        return { data: branchId ? warehouses.filter((row) => row.branchId === branchId) : warehouses }
      }
      if (url.endsWith("/stocks/sku1")) {
        return { data: {
          skuId: "sku1", totalOnHandQty: "34", totalReservedQty: "2", totalAvailableQty: "32",
          totalInTransitQty: "6", totalValuationAmount: 961, warehouses: [balances.A1[0], a2Stock]
        } }
      }
      if (url.endsWith("/stocks") && balances[warehouseId]) {
        const rows = balances[warehouseId].filter((row) => !skuId || row.skuId === skuId)
        const totalPages = Math.max(1, Math.ceil(rows.length / limit))
        return { data: {
          data: rows.slice((page - 1) * limit, page * limit),
          pagination: { currentPage: page, totalPages, totalRecords: rows.length, nextPage: page < totalPages ? page + 1 : undefined }
        } }
      }
      if (url.endsWith("/stock-thresholds") && balances[warehouseId]) {
        const threshold = {
          id: "minimum", warehouseId, skuId: "sku3", minQty: "5", maxQty: null,
          onHandQty: "0", reservedQty: "0", availableQty: "0", isAlert: true, updatedAt: ""
        }
        return { data: warehouseId === "A2" ? [threshold] : [] }
      }
      if (url === "/catalog/api/v1/variants" && typeof ids === "string") {
        const rows = ids.split(",").map((id) => variants.get(id)).filter(Boolean)
        return { data: { data: rows.slice(0, limit), pagination: { currentPage: 1, totalPages: 1, totalRecords: rows.length } } }
      }
      throw new Error(`Request outside the stock overview: ${url}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const branchSelect = screen.getByRole("combobox", { name: /Chi nhánh/ })
    const mainRow = await screen.findByRole("row", { name: /Sản phẩm chung/ })
    expect(within(mainRow).getByRole("cell", { name: "11" })).toBeVisible()
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/warehouses", withParams({ branchId: "A" }))
    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    expect(warehouseSelect).toHaveValue("A1")
    expect(within(warehouseSelect).queryByRole("option", { name: /A-QUARANTINE/ })).toBeNull()
    expect(within(warehouseSelect).queryByRole("option", { name: /B1/ })).toBeNull()

    fireEvent.change(warehouseSelect, { target: { value: "A2" } })
    const onHandMetric = screen.getByText("Tồn thực tế", { selector: "p" }).closest("section")!
    expect(await within(onHandMetric).findByText("129")).toBeVisible()
    const attentionMetric = screen.getByText("Sản phẩm cần chú ý").closest("section")!
    expect(within(attentionMetric).getByText("1")).toBeVisible()
    const inTransitMetric = screen.getByText("Hàng đang chuyển", { selector: "p" }).closest("section")!
    expect(within(inTransitMetric).getByText("6")).toBeVisible()
    const stockValueMetric = screen.getByText("Tổng giá trị tồn", { selector: "p" }).closest("section")!
    expect(within(stockValueMetric).getByText(/1\.911\s*₫/)).toBeVisible()
    expect(screen.getByRole("navigation", { name: "Phân trang tồn kho" })).toHaveTextContent("Trang 1 / 11 · 10 SKU mỗi trang")
    const tableSearch = screen.getByRole("textbox", { name: /Tìm trong bảng tồn kho/ })
    fireEvent.change(tableSearch, { target: { value: "SKU1" } })
    const updatedMainRow = screen.getByText("Sản phẩm chung").closest("tr")!
    expect(within(updatedMainRow).getByRole("cell", { name: "23" })).toBeVisible()
    expect(within(updatedMainRow).getByRole("cell", { name: "6" })).toBeVisible()
    expect(within(updatedMainRow).getByRole("cell", { name: /37\s*₫/ })).toBeVisible()
    expect(within(updatedMainRow).getByRole("cell", { name: /851\s*₫/ })).toBeVisible()
    fireEvent.change(tableSearch, { target: { value: "SKU-LAST" } })
    expect(await screen.findByText("Sản phẩm trang hai")).toBeVisible()
    expect(screen.queryByText("Sản phẩm chung")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa tìm kiếm" }))
    fireEvent.change(tableSearch, { target: { value: "SKU1" } })
    expect(await screen.findByText("Sản phẩm chung")).toBeVisible()
    const levelFilter = screen.getByRole("combobox", { name: "Trạng thái" })
    expect(within(screen.getByRole("combobox", { name: "Sắp xếp theo" })).getByRole("option", { name: "Giá vốn BQ" })).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa tìm kiếm" }))
    fireEvent.change(levelFilter, { target: { value: "out_of_stock" } })
    expect(await screen.findByText("Sản phẩm chỉ có định mức")).toBeVisible()
    expect(screen.queryByText("Sản phẩm chung")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Xóa bộ lọc" }))
    fireEvent.change(tableSearch, { target: { value: "SKU1" } })
    expect(await screen.findByText("Sản phẩm chung")).toBeVisible()
    fireEvent.click(within(screen.getByText("Sản phẩm chung").closest("tr")!).getByRole("button", { name: "Sản phẩm chung" }))
    const detail = await screen.findByRole("dialog", { name: "Chi tiết tồn kho theo SKU" })
    const detailHeading = await within(detail).findByRole("heading", { name: "Kho đang chọn · A2" })
    const selectedWarehouseDetail = within(detailHeading.closest("section")!)
    expect(within(selectedWarehouseDetail.getByText("Đang chuyển").parentElement!).getByText("6")).toBeVisible()
    expect(within(selectedWarehouseDetail.getByText("Giá vốn").parentElement!).getByText(/37\s*₫/)).toBeVisible()
    expect(within(selectedWarehouseDetail.getByText("Giá trị tồn").parentElement!).getByText(/851\s*₫/)).toBeVisible()
    expect(await within(detail).findByRole("row", { name: /A1/ })).toBeVisible()
    const selectedWarehouseRow = within(detail).getByRole("row", { name: /A2/ })
    expect(within(selectedWarehouseRow).getByRole("cell", { name: "23" })).toBeVisible()
    expect(within(detail).getByText("Tổng tồn").parentElement).toHaveTextContent("34")
    expect(get.mock.calls.some(([url]) => url === "/inventory/api/v1/stocks/sku1")).toBe(true)
    fireEvent.click(within(detail).getByRole("button", { name: "Đóng" }))
    expect(screen.queryByRole("dialog", { name: "Chi tiết tồn kho theo SKU" })).toBeNull()
    fireEvent.change(tableSearch, { target: { value: "SKU-MIN" } })
    const thresholdRow = screen.getByText("Sản phẩm chỉ có định mức").closest("tr")!
    expect(within(thresholdRow).getByRole("cell", { name: /Tối thiểu 5.*Tối đa —/ })).toBeVisible()
    expect(within(thresholdRow).getByText("Hết hàng")).toBeVisible()
    fireEvent.click(within(thresholdRow).getByRole("button", { name: "Sửa định mức Sản phẩm chỉ có định mức" }))
    const thresholdDialog = screen.getByRole("dialog", { name: "Sửa định mức" })
    expect(within(thresholdDialog).getByText("Sản phẩm chỉ có định mức")).toBeVisible()
    fireEvent.change(within(thresholdDialog).getByRole("spinbutton", { name: "Tồn tối thiểu" }), { target: { value: "6" } })
    fireEvent.change(within(thresholdDialog).getByRole("spinbutton", { name: "Tồn tối đa" }), { target: { value: "12" } })
    fireEvent.submit(within(thresholdDialog).getByRole("button", { name: "Lưu định mức" }).closest("form")!)
    await waitFor(() => expect(put).toHaveBeenCalledWith("/inventory/api/v1/stock-thresholds", {
      warehouseId: "A2", skuId: "sku3", minQty: "6.000", maxQty: "12.000"
    }))
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Sửa định mức/ })).toBeNull())
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stocks", withParams({ warehouseId: "A2", page: 1, limit: 100 }))
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stocks", withParams({ warehouseId: "A2", page: 2, limit: 100 }))
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stock-thresholds", withParams({ warehouseId: "A2" }))
    const metadataCalls = get.mock.calls.filter(([url]) => url === "/catalog/api/v1/variants")
    expect(metadataCalls.every(([, config]) => config?.params.limit === 100 && config.params.ids.split(",").length <= 100)).toBe(true)
    expect(metadataCalls.flatMap(([, config]) => config?.params.ids.split(","))).toEqual(expect.arrayContaining(["sku1", "sku2", "sku3"]))

    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    const csvUrl = vi.spyOn(URL, "createObjectURL")
    try {
      fireEvent.change(tableSearch, { target: { value: "SKU-LAST" } })
      expect(await screen.findByText("Sản phẩm trang hai")).toBeVisible()
      fireEvent.click(screen.getByRole("button", { name: "Xuất tồn kho" }))
      await waitFor(() => expect(download).toHaveBeenCalledOnce())
      const csv = csvUrl.mock.calls[0][0] as Blob
      expect(csv.type).toContain("text/csv")
      const contents = await csv.text()
      expect(contents).toContain("Mã chi nhánh")
      expect(contents).toContain("Mã kho")
      expect(contents).toContain("Cập nhật cuối")
      expect(contents).toContain("A2")
      expect(contents).toContain("SKU-LAST")
      expect(contents).not.toContain("SKU-MIN")
      expect(contents).not.toContain("SKU1")
      expect(contents).not.toContain("SKU-B")
    } finally {
      download.mockRestore()
      csvUrl.mockRestore()
    }
    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa tìm kiếm" }))

    fireEvent.change(branchSelect, { target: { value: "B" } })
    await screen.findByRole("cell", { name: "Sản phẩm B1" })
    expect(screen.getByRole("combobox", { name: /Kho thao tác/ })).toHaveValue("B1")
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/warehouses", withParams({ branchId: "B" }))
    expect(screen.queryByText("Sản phẩm chung")).toBeNull()

    const beforeBranchC = get.mock.calls.length
    fireEvent.change(branchSelect, { target: { value: "C" } })
    await screen.findByText(/chưa có kho đang hoạt động/i)
    expect(screen.getByRole("button", { name: "Xuất tồn kho" })).toBeDisabled()
    expect(get.mock.calls.slice(beforeBranchC).some(([url]) => url.endsWith("/stocks"))).toBe(false)
    const overviewUsesBranchTotals = get.mock.calls.some(([url]) => /\/(stock-levels|stock\/(summary|export))$/.test(url))
    expect(overviewUsesBranchTotals).toBe(false)
  })

  it("opens the merged tab from the old balances link and lets users inspect accessible branchless warehouses", async () => {
    route.tab = "balances"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A")] })
    vi.mocked(listActiveVariants).mockResolvedValue([])

    const warehouses: Warehouse[] = [
      warehouse("A1", "A", true),
      { ...warehouse("CENTRAL1", "", false), branchId: null, kind: "CENTRAL", name: "Kho trung tâm chính" },
      { ...warehouse("QUARANTINE1", "", false), branchId: null, kind: "QUARANTINE", name: "Kho cách ly chính" }
    ]
    const item = variant("sku1", "SKU1", "Sản phẩm thử nghiệm")
    const quantities: Record<string, number> = { A1: 11, CENTRAL1: 22, QUARANTINE1: 33 }
    const get = vi.mocked(gatewayClient.get)
    get.mockImplementation(async (url, config) => {
      const { branchId, warehouseId } = config?.params ?? {}
      if (url.endsWith("/warehouses")) return { data: branchId ? warehouses.filter((row) => row.branchId === branchId) : warehouses }
      if (url.endsWith("/stocks") && warehouseId && quantities[warehouseId]) return { data: {
        data: [balance(warehouseId, item.variantId, quantities[warehouseId], 1)],
        pagination: { currentPage: 1, totalPages: 1, totalRecords: 1 }
      } }
      if (url.endsWith("/stock-thresholds")) return { data: [] }
      if (url.endsWith("/variants")) return { data: { data: [item], pagination: { currentPage: 1, totalPages: 1, totalRecords: 1 } } }
      throw new Error(`Request outside the merged stock tab: ${url}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const initialRow = await screen.findByRole("row", { name: /Sản phẩm thử nghiệm/ })
    expect(within(initialRow).getByRole("cell", { name: "11" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Xuất tồn kho" })).toBeEnabled()
    expect(screen.getByRole("tab", { name: "Tồn kho", selected: true })).toBeVisible()
    expect(screen.queryByRole("tab", { name: "Tồn theo kho" })).toBeNull()
    expect(get.mock.calls.some(([url, config]) => url === "/inventory/api/v1/warehouses" && !config?.params?.branchId)).toBe(true)

    const branchSelect = screen.getByRole<HTMLSelectElement>("combobox", { name: /Chi nhánh/ })
    const branchless = within(branchSelect).getByRole<HTMLOptionElement>("option", { name: /Kho trung tâm \/ cách ly/i })
    fireEvent.change(branchSelect, { target: { value: branchless.value } })
    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    expect(within(warehouseSelect).getByRole("option", { name: /Kho trung tâm chính/ })).toBeVisible()
    expect(within(warehouseSelect).getByRole("option", { name: /Kho cách ly chính/ })).toBeVisible()
    fireEvent.change(warehouseSelect, { target: { value: "CENTRAL1" } })
    expect(await screen.findByRole("cell", { name: "22" })).toBeVisible()
    fireEvent.change(warehouseSelect, { target: { value: "QUARANTINE1" } })
    expect(await screen.findByRole("cell", { name: "33" })).toBeVisible()
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stocks", withParams({ warehouseId: "QUARANTINE1" }))

  })

  it("scopes stock movements to the selected branch warehouse and hides overview metrics", async () => {
    route.tab = "ledger"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B"), branch("C")] })
    const movementVariant = variant("movement-sku", "SKU-MOVE-01", "Sản phẩm biến động")
    const saleVariant = variant("sale-sku", "SKU-SALE-01", "Sản phẩm bán hàng")
    vi.mocked(listActiveVariants).mockResolvedValue([movementVariant, saleVariant])
    const warehouses = [
      warehouse("A2", "A", false), warehouse("A1", "A", true),
      { ...warehouse("A-QUARANTINE", "A", false), kind: "QUARANTINE" as const },
      { ...warehouse("SHARED-QUARANTINE", "A", false), branchId: null, kind: "QUARANTINE" as const },
      warehouse("B1", "B", true), warehouse("C1", "C", true, "INACTIVE")
    ]
    const get = vi.mocked(gatewayClient.get)
    get.mockImplementation(async (url, config) => {
      const { branchId, warehouseId } = config?.params ?? {}
      if (url.endsWith("/warehouses")) return { data: branchId ? warehouses.filter((row) => row.branchId === branchId) : warehouses }
      if (url.endsWith("/stock-movements")) return { data: {
        data: [{
          id: `movement-${warehouseId}`,
          warehouseId,
          skuId: movementVariant.variantId,
          movementType: "RECEIPT",
          qtyBefore: "0",
          qtyDelta: "5",
          onHandAfter: "5",
          reservedAfter: "0",
          unitCost: 30_000,
          avgCostAfter: 30_000,
          referenceType: "stock_receipt",
          referenceId: null,
          reason: "Nhập thử",
          occurredAt: "2026-12-10T00:00:00Z",
          createdAt: "2026-12-10T00:00:00Z"
        }, {
          id: `sale-${warehouseId}`,
          warehouseId,
          skuId: saleVariant.variantId,
          movementType: "SALE_COMMIT",
          qtyBefore: "5",
          qtyDelta: "-1",
          onHandAfter: "4",
          reservedAfter: "0",
          unitCost: 20_000,
          avgCostAfter: 20_000,
          referenceType: "sale",
          referenceId: null,
          reason: "Bán tại quầy",
          occurredAt: "2026-12-10T01:00:00Z",
          createdAt: "2026-12-10T01:00:00Z"
        }, ...Array.from({ length: 9 }, (_, index) => ({
          id: `filler-movement-${warehouseId}-${index}`, warehouseId, skuId: `FILLER-MOVEMENT-${index}`,
          movementType: "ADJUSTMENT", qtyBefore: "1", qtyDelta: "1", onHandAfter: "2", reservedAfter: "0",
          unitCost: 1_000, avgCostAfter: 1_000, referenceType: "adjustment", referenceId: null, reason: "Dòng phân trang",
          occurredAt: "2026-12-10T00:00:00Z",
          createdAt: "2026-12-10T00:00:00Z"
        }))],
        pagination: { currentPage: 1, totalPages: 1, totalRecords: 11, limit: 100 }
      } }
      throw new Error(`Request outside movement scope: ${url} ${warehouseId ?? ""}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const branchSelect = screen.getByRole("combobox", { name: /Chi nhánh/ })
    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    expect(screen.queryByRole("tab", { name: "Sổ kho" })).toBeNull()
    expect(screen.getByRole("tab", { name: "Biến động kho" })).toHaveAttribute("aria-selected", "true")
    await waitFor(() => expect(warehouseSelect).toHaveValue("A1"))
    expect(within(warehouseSelect).getByRole("option", { name: /A1/ })).toBeVisible()
    expect(within(warehouseSelect).getByRole("option", { name: /A2/ })).toBeVisible()
    expect(within(warehouseSelect).queryByRole("option", { name: /A-QUARANTINE/ })).toBeNull()
    expect(within(warehouseSelect).queryByRole("option", { name: /B1/ })).toBeNull()
    expect(screen.queryByText("Tồn thực tế", { selector: "p" })).toBeNull()
    expect(screen.queryByRole("columnheader", { name: "Kho" })).toBeNull()
    expect(screen.getByRole("columnheader", { name: "Giá vốn giao dịch" })).toBeVisible()
    expect(screen.queryByRole("columnheader", { name: "Đang giữ sau" })).toBeNull()
    expect(screen.queryByRole("columnheader", { name: "Giá vốn BQ sau" })).toBeNull()
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stock-movements", withParams({ warehouseId: "A1", page: 1, limit: 100 }))
    expect(get.mock.calls.some(([url]) => url.endsWith("/ledger-entries"))).toBe(false)
    expect(get.mock.calls.some(([url]) => url.endsWith("/stock/summary"))).toBe(false)
    const movementPagination = await screen.findByRole("navigation", { name: "Phân trang biến động kho" })
    expect(movementPagination).toHaveTextContent("Trang 1 / 2 · 10 dòng mỗi trang")
    fireEvent.click(within(movementPagination).getByRole("button", { name: "Trang sau" }))
    await waitFor(() => expect(movementPagination).toHaveTextContent("Trang 2 / 2"))
    fireEvent.click(within(movementPagination).getByRole("button", { name: "Trang trước" }))
    await waitFor(() => expect(movementPagination).toHaveTextContent("Trang 1 / 2"))

    const searchInput = screen.getByRole("textbox", { name: /Tìm kiếm sản phẩm \/ SKU/ })
    expect(await screen.findByText(/Sản phẩm biến động/)).toBeVisible()
    fireEvent.change(searchInput, { target: { value: "Sản phẩm biến động" } })
    expect(screen.getByText(/Sản phẩm biến động/)).toBeVisible()
    fireEvent.change(searchInput, { target: { value: "sku-move-01" } })
    expect(screen.getByText(/Sản phẩm biến động/)).toBeVisible()
    fireEvent.change(searchInput, { target: { value: "không tồn tại" } })
    expect(screen.queryByText(/Sản phẩm biến động/)).toBeNull()
    expect(screen.getByText("Không tìm thấy biến động phù hợp.")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa tìm kiếm biến động" }))
    expect(screen.getByText(/Sản phẩm biến động/)).toBeVisible()

    const movementTypeSelect = screen.getByRole("combobox", { name: "Lọc loại biến động" })
    expect(within(movementTypeSelect).getByRole("option", { name: "Nhập kho" })).toBeVisible()
    expect(within(movementTypeSelect).getByRole("option", { name: "Xuất kho" })).toBeVisible()
    expect(within(movementTypeSelect).getByRole("option", { name: "Chuyển đi" })).toBeVisible()
    expect(within(movementTypeSelect).getByRole("option", { name: "Chuyển đến" })).toBeVisible()
    expect(within(movementTypeSelect).getByRole("option", { name: "Bán hàng" })).toBeVisible()
    expect(within(movementTypeSelect).getByRole("option", { name: "Kiểm kho" })).toBeVisible()
    expect(within(movementTypeSelect).getByRole("option", { name: "Điều chỉnh" })).toBeVisible()
    fireEvent.change(movementTypeSelect, { target: { value: "SALE" } })
    expect(screen.getByText(/Sản phẩm bán hàng/)).toBeVisible()
    expect(screen.queryByText(/Sản phẩm biến động/)).toBeNull()
    fireEvent.change(movementTypeSelect, { target: { value: "RECEIPT" } })
    expect(screen.getByText(/Sản phẩm biến động/)).toBeVisible()
    expect(screen.queryByText(/Sản phẩm bán hàng/)).toBeNull()
    fireEvent.change(movementTypeSelect, { target: { value: "ALL" } })

    const referenceTypeSelect = screen.getByRole("combobox", { name: "Lọc loại chứng từ" })
    expect(within(referenceTypeSelect).getByRole("option", { name: "Phiếu nhập" })).toBeVisible()
    expect(within(referenceTypeSelect).getByRole("option", { name: "Phiếu xuất" })).toBeVisible()
    expect(within(referenceTypeSelect).getByRole("option", { name: "Phiếu chuyển" })).toBeVisible()
    expect(within(referenceTypeSelect).getByRole("option", { name: "Phiếu kiểm" })).toBeVisible()
    expect(within(referenceTypeSelect).getByRole("option", { name: "Đơn hàng" })).toBeVisible()
    fireEvent.change(referenceTypeSelect, { target: { value: "ORDER" } })
    expect(screen.getByText(/Sản phẩm bán hàng/)).toBeVisible()
    expect(screen.queryByText(/Sản phẩm biến động/)).toBeNull()
    fireEvent.change(referenceTypeSelect, { target: { value: "RECEIPT" } })
    expect(screen.getByText(/Sản phẩm biến động/)).toBeVisible()
    fireEvent.change(referenceTypeSelect, { target: { value: "ALL" } })

    const fromDate = screen.getByLabelText("Từ ngày")
    const toDate = screen.getByLabelText("Đến ngày")
    fireEvent.change(fromDate, { target: { value: "2026-12-10" } })
    fireEvent.change(toDate, { target: { value: "2026-12-10" } })
    expect(screen.getByText(/Sản phẩm biến động/)).toBeVisible()
    expect(screen.getByText(/Sản phẩm bán hàng/)).toBeVisible()
    fireEvent.change(toDate, { target: { value: "2026-12-11" } })
    fireEvent.change(fromDate, { target: { value: "2026-12-11" } })
    expect(screen.getByText("Không tìm thấy biến động phù hợp.")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Xóa ngày" }))
    expect(screen.getByText(/Sản phẩm biến động/)).toBeVisible()
    expect(screen.getByRole("button", { name: "Hôm nay" })).toBeVisible()
    expect(screen.getByRole("button", { name: "7 ngày" })).toBeVisible()
    expect(screen.getByRole("button", { name: "30 ngày" })).toBeVisible()

    const sorting = screen.getByRole("combobox", { name: "Sắp xếp biến động" })
    expect(within(sorting).getByRole("option", { name: "Mới nhất" })).toBeVisible()
    expect(within(sorting).getByRole("option", { name: "Cũ nhất" })).toBeVisible()
    expect(within(sorting).getByRole("option", { name: "Số lượng thay đổi lớn nhất" })).toBeVisible()
    expect(within(sorting).getByRole("option", { name: "Giá vốn cao nhất" })).toBeVisible()
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Sản phẩm bán hàng")
    fireEvent.change(sorting, { target: { value: "OLDEST" } })
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Sản phẩm biến động")
    fireEvent.change(sorting, { target: { value: "QUANTITY" } })
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Sản phẩm biến động")
    fireEvent.change(sorting, { target: { value: "COST" } })
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Sản phẩm biến động")

    fireEvent.change(branchSelect, { target: { value: "B" } })
    await waitFor(() => expect(warehouseSelect).toHaveValue("B1"))
    expect(within(warehouseSelect).getByRole("option", { name: /B1/ })).toBeVisible()
    expect(within(warehouseSelect).queryByRole("option", { name: /A1/ })).toBeNull()
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stock-movements", withParams({ warehouseId: "B1", page: 1, limit: 100 }))

    const callsBeforeEmptyBranch = get.mock.calls.length
    fireEvent.change(branchSelect, { target: { value: "C" } })
    await screen.findByText("Chi nhánh này chưa có kho đang hoạt động.")
    expect(get.mock.calls.slice(callsBeforeEmptyBranch).some(([url]) => url.endsWith("/stock-movements"))).toBe(false)

    expect(within(branchSelect).getByRole("option", { name: "Kho trung tâm / cách ly" })).toBeVisible()
    fireEvent.change(branchSelect, { target: { value: "unassigned-warehouses" } })
    await waitFor(() => expect(warehouseSelect).toHaveValue("SHARED-QUARANTINE"))
    expect(within(warehouseSelect).getByRole("option", { name: /SHARED-QUARANTINE/ })).toBeVisible()
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stock-movements", withParams({ warehouseId: "SHARED-QUARANTINE", page: 1, limit: 100 }))
  })

  it("scopes thresholds to the selected branch warehouse and hides overview metrics", async () => {
    route.tab = "thresholds"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B")] })
    const normalVariant = variant("normal-sku", "SKU-NORMAL", "Alpha")
    const alertVariant = variant("alert-sku", "SKU-ALERT", "Zeta")
    vi.mocked(listActiveVariants).mockResolvedValue([normalVariant, alertVariant])
    const warehouses = [
      warehouse("A2", "A", false), warehouse("A1", "A", true),
      { ...warehouse("A-QUARANTINE", "A", false), kind: "QUARANTINE" as const },
      { ...warehouse("SHARED-QUARANTINE", "A", false), branchId: null, kind: "QUARANTINE" as const },
      warehouse("B1", "B", true)
    ]
    const get = vi.mocked(gatewayClient.get)
    get.mockImplementation(async (url, config) => {
      const { branchId, warehouseId } = config?.params ?? {}
      if (url.endsWith("/warehouses")) return { data: branchId ? warehouses.filter((row) => row.branchId === branchId) : warehouses }
      if (url.endsWith("/stock-thresholds")) return { data: [
        { id: `normal-${warehouseId}`, warehouseId, skuId: normalVariant.variantId, minQty: "5", maxQty: "20", onHandQty: "8", reservedQty: "0", availableQty: "8", isAlert: false, updatedAt: "" },
        { id: `alert-${warehouseId}`, warehouseId, skuId: alertVariant.variantId, minQty: "10", maxQty: null, onHandQty: "2", reservedQty: "0", availableQty: "2", isAlert: true, updatedAt: "" },
        ...Array.from({ length: 9 }, (_, index) => ({ id: `filler-threshold-${warehouseId}-${index}`, warehouseId, skuId: `ZZZ-FILLER-${index}`, minQty: "1", maxQty: null, onHandQty: "5", reservedQty: "0", availableQty: "5", isAlert: false, updatedAt: "" }))
      ] }
      throw new Error(`Request outside threshold scope: ${url} ${warehouseId ?? ""}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const branchSelect = screen.getByRole("combobox", { name: /Chi nhánh/ })
    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    await waitFor(() => expect(warehouseSelect).toHaveValue("A1"))
    expect(within(warehouseSelect).getByRole("option", { name: /A1/ })).toBeVisible()
    expect(within(warehouseSelect).getByRole("option", { name: /A2/ })).toBeVisible()
    expect(within(warehouseSelect).queryByRole("option", { name: /B1/ })).toBeNull()
    expect(within(warehouseSelect).queryByRole("option", { name: /A-QUARANTINE/ })).toBeNull()
    expect(screen.queryByText("Tồn thực tế", { selector: "p" })).toBeNull()
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stock-thresholds", withParams({ warehouseId: "A1" }))
    expect(get.mock.calls.some(([url]) => url.endsWith("/stock/summary"))).toBe(false)
    const thresholdPagination = await screen.findByRole("navigation", { name: "Phân trang định mức" })
    expect(thresholdPagination).toHaveTextContent("Trang 1 / 2 · 10 dòng mỗi trang")
    fireEvent.click(within(thresholdPagination).getByRole("button", { name: "Trang sau" }))
    expect(thresholdPagination).toHaveTextContent("Trang 2 / 2")
    fireEvent.click(within(thresholdPagination).getByRole("button", { name: "Trang trước" }))
    expect(screen.queryByRole("button", { name: "Theo chi nhánh" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Theo kho" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Thêm định mức" }))
    const thresholdDialog = screen.getByRole("dialog", { name: "Thêm định mức" })
    expect(within(thresholdDialog).getByText("Chi nhánh hiện tại")).toBeVisible()
    expect(within(thresholdDialog).getByText(/A1 \(A1\)/)).toBeVisible()
    expect(within(thresholdDialog).getByRole("checkbox", { name: /Áp dụng cho tất cả kho của chi nhánh hiện tại/ })).toBeVisible()
    expect(within(thresholdDialog).queryByText(/kho đang hoạt động/)).toBeNull()
    const productCombobox = within(thresholdDialog).getByRole("combobox", { name: "Sản phẩm" })
    fireEvent.change(productCombobox, { target: { value: "sku-alert" } })
    const productResults = within(thresholdDialog).getByRole("listbox", { name: "Kết quả sản phẩm" })
    const alertOption = within(productResults).getByRole("option", { name: /Zeta.*SKU.*SKU-ALERT/ })
    expect(alertOption).toBeVisible()
    expect(within(productResults).queryByRole("option", { name: /Alpha/ })).toBeNull()
    fireEvent.click(alertOption)
    expect(productCombobox).toHaveValue("Zeta (SKU-ALERT)")
    const overwriteWarning = await within(thresholdDialog).findByRole("alert")
    expect(overwriteWarning).toHaveTextContent("SKU này đã có định mức")
    expect(overwriteWarning).toHaveTextContent("A1")
    expect(overwriteWarning).not.toHaveTextContent("A2")
    fireEvent.click(within(thresholdDialog).getByRole("checkbox", { name: /Áp dụng cho tất cả kho của chi nhánh hiện tại/ }))
    await waitFor(() => expect(overwriteWarning).toHaveTextContent("A2"))
    expect(productCombobox).toHaveAttribute("readonly")
    fireEvent.change(productCombobox, { target: { value: "Alpha" } })
    expect(productCombobox).toHaveValue("Zeta (SKU-ALERT)")
    expect(within(thresholdDialog).queryByRole("listbox", { name: "Kết quả sản phẩm" })).toBeNull()
    fireEvent.click(within(thresholdDialog).getByRole("button", { name: "Xóa sản phẩm đã chọn" }))
    expect(productCombobox).toHaveValue("")
    expect(productCombobox).not.toHaveAttribute("readonly")
    expect(within(thresholdDialog).getByRole("listbox", { name: "Kết quả sản phẩm" })).toBeVisible()
    fireEvent.click(within(thresholdDialog).getByRole("button", { name: "Đóng" }))

    expect(await screen.findByText(/Zeta/)).toBeVisible()
    const thresholdSearch = screen.getByRole("textbox", { name: /Tìm kiếm sản phẩm \/ SKU/ })
    fireEvent.change(thresholdSearch, { target: { value: "sku-alert" } })
    expect(screen.getByText(/Zeta/)).toBeVisible()
    expect(screen.queryByText(/Alpha/)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa tìm kiếm định mức" }))
    const statusFilter = screen.getByRole("combobox", { name: "Lọc trạng thái định mức" })
    fireEvent.change(statusFilter, { target: { value: "NORMAL" } })
    expect(screen.getByText(/Alpha/)).toBeVisible()
    expect(screen.queryByText(/Zeta/)).toBeNull()
    fireEvent.change(statusFilter, { target: { value: "ALL" } })
    const thresholdSort = screen.getByRole("combobox", { name: "Sắp xếp định mức" })
    expect(within(thresholdSort).getByRole("option", { name: "Tên sản phẩm A–Z" })).toBeVisible()
    expect(within(thresholdSort).getByRole("option", { name: "Tồn khả dụng thấp nhất" })).toBeVisible()
    expect(within(thresholdSort).getByRole("option", { name: "Định mức tối thiểu cao nhất" })).toBeVisible()
    expect(within(thresholdSort).queryByRole("option", { name: "Mức thiếu hụt lớn nhất" })).toBeNull()
    fireEvent.change(thresholdSort, { target: { value: "MINIMUM" } })
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Zeta")

    fireEvent.change(branchSelect, { target: { value: "B" } })
    await waitFor(() => expect(warehouseSelect).toHaveValue("B1"))
    expect(within(warehouseSelect).getByRole("option", { name: /B1/ })).toBeVisible()
    expect(within(warehouseSelect).queryByRole("option", { name: /A1/ })).toBeNull()
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stock-thresholds", withParams({ warehouseId: "B1" }))

    expect(within(branchSelect).getByRole("option", { name: "Kho trung tâm / cách ly" })).toBeVisible()
    fireEvent.change(branchSelect, { target: { value: "unassigned-warehouses" } })
    await waitFor(() => expect(warehouseSelect).toHaveValue("SHARED-QUARANTINE"))
    expect(get).toHaveBeenCalledWith("/inventory/api/v1/stock-thresholds", withParams({ warehouseId: "SHARED-QUARANTINE" }))
    fireEvent.click(screen.getByRole("button", { name: "Thêm định mức" }))
    const sharedThresholdDialog = screen.getByRole("dialog", { name: "Thêm định mức" })
    expect(within(sharedThresholdDialog).getByText("Kho trung tâm / cách ly")).toBeVisible()
    expect(within(sharedThresholdDialog).queryByRole("checkbox", { name: /Áp dụng cho tất cả kho của chi nhánh hiện tại/ })).toBeNull()
  })

  it("runs reconciliation for the authorized scope without misleading branch or warehouse selectors", async () => {
    route.tab = "reconcile"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A")] })
    const reconciledVariant = variant("sku-reconcile", "SKU-RECONCILE", "Sản phẩm đối soát")
    vi.mocked(listActiveVariants).mockResolvedValue([reconciledVariant])
    const reconciledWarehouse = warehouse("A1", "A", true)
    vi.mocked(gatewayClient.get).mockResolvedValue({ data: [reconciledWarehouse] })
    vi.mocked(gatewayClient.post).mockResolvedValue({ data: {
      tenantId: "tenant-1",
      checkedAt: "2026-12-12T00:00:00Z",
      checkedBalancesCount: 1,
      consistent: false,
      mismatchesCount: 1,
      mismatches: [{
        warehouseId: reconciledWarehouse.id,
        skuId: reconciledVariant.variantId,
        kind: "ON_HAND_VS_LEDGER",
        balanceValue: "5.000",
        expectedValue: "4.000",
        delta: "1.000"
      }]
    } })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    expect(screen.queryByRole("combobox", { name: /Chi nhánh/ })).toBeNull()
    expect(screen.queryByRole("combobox", { name: /Kho thao tác/ })).toBeNull()
    expect(screen.queryByText("Tồn thực tế", { selector: "p" })).toBeNull()
    expect(screen.getByText(/toàn bộ kho bạn có quyền truy cập trong tenant/i)).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Chạy đối soát" }))

    await waitFor(() => expect(gatewayClient.post).toHaveBeenCalledWith("/inventory/api/v1/stocks/reconcile"))
    expect(await screen.findByText("A1 (A1)")).toBeVisible()
    expect(screen.getByText(/Sản phẩm đối soát.*SKU-RECONCILE/)).toBeVisible()
    expect(screen.getByText("Tồn thực tế lệch sổ biến động")).toBeVisible()
  })

  it("scopes receipts to the selected branch warehouse and uses that warehouse in the create form", async () => {
    route.tab = "receipts"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B")] })
    const receiptVariant = variant("receipt-sku", "SKU-RECEIPT", "Sản phẩm nhập kho")
    vi.mocked(listActiveVariants).mockResolvedValue([receiptVariant])
    const receiptWarehouses = [warehouse("A1", "A", true), warehouse("A2", "A", false), warehouse("B1", "B", true)]
    vi.mocked(gatewayClient.get).mockImplementation(async (url, config) => {
      if (url.endsWith("/warehouses")) {
        const branchId = config?.params?.branchId
        return { data: branchId ? receiptWarehouses.filter((item) => item.branchId === branchId) : receiptWarehouses }
      }
      if (url.endsWith("/stock-receipts")) return { data: [] }
      if (url.endsWith("/stocks")) return { data: { data: [], pagination: { currentPage: 1, totalPages: 1, totalRecords: 0 } } }
      if (url.endsWith("/suppliers")) return { data: [] }
      if (url.endsWith("/purchase-orders")) return { data: [] }
      throw new Error(`Unexpected receipt request: ${url}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    await waitFor(() => expect(warehouseSelect).toHaveValue("A1"))
    expect(within(warehouseSelect).getByRole("option", { name: /A2/ })).toBeVisible()
    expect(within(warehouseSelect).queryByRole("option", { name: /B1/ })).toBeNull()
    fireEvent.change(warehouseSelect, { target: { value: "A2" } })
    await waitFor(() => expect(gatewayClient.get).toHaveBeenCalledWith("/inventory/api/v1/stock-receipts", withParams({ warehouseId: "A2" })))

    fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu nhập" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).queryByRole("combobox", { name: "Kho *" })).toBeNull()
    const productSearch = within(dialog).getByRole("combobox", { name: "Tìm sản phẩm" })
    fireEvent.change(productSearch, { target: { value: "SKU-RECEIPT" } })
    fireEvent.click(within(dialog).getByRole("option", { name: /Sản phẩm nhập kho.*SKU-RECEIPT/ }))
    expect(within(dialog).getByRole("spinbutton", { name: /Giá vốn/ })).toHaveValue(null)
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: /Giá vốn/ }), { target: { value: "5000" } })
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: /Số lượng/ }), { target: { value: "2" } })
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Mã phiếu" }), { target: { value: "pnk-001" } })
    fireEvent.submit(dialog.querySelector("form")!)
    await waitFor(() => expect(gatewayClient.post).toHaveBeenCalledWith(
      "/inventory/api/v1/stock-receipts",
      expect.objectContaining({
        warehouseId: "A2",
        code: "PNK-001",
        sourceType: "MANUAL",
        items: [expect.objectContaining({ skuId: receiptVariant.variantId, qty: "2.000", unitCost: 5000 })]
      }),
      expect.objectContaining({ headers: expect.objectContaining({ "Idempotency-Key": expect.any(String) }) })
    ))
  })

  it("scopes issues to the selected branch warehouse and uses it in the create form", async () => {
    route.tab = "issues"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B")] })
    const issueVariant = variant("issue-sku", "SKU-ISSUE", "Sản phẩm xuất kho")
    vi.mocked(listActiveVariants).mockResolvedValue([issueVariant])
    const issueWarehouses = [
      warehouse("A1", "A", true),
      warehouse("A2", "A", false),
      warehouse("B1", "B", true)
    ]
    const get = vi.mocked(gatewayClient.get)
    const post = vi.mocked(gatewayClient.post)
    post.mockResolvedValue({ data: {} } as never)
    get.mockImplementation(async (url, config) => {
      if (url.endsWith("/warehouses")) {
        const branchId = config?.params?.branchId
        return {
          data: branchId
            ? issueWarehouses.filter((item) => item.branchId === branchId)
            : issueWarehouses
        }
      }
      if (url.endsWith("/stock-issues")) return { data: [] }
      if (url.endsWith("/stock/summary")) {
        return {
          data: {
            branchId: null,
            skuCount: 0,
            onHand: 0,
            reserved: 0,
            available: 0,
            belowMinCount: 0,
            outOfStockCount: 0,
            stockValue: 0
          }
        }
      }
      throw new Error(`Unexpected issue request: ${url}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const branchSelect = screen.getByRole("combobox", { name: /Chi nhánh/ })
    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    await waitFor(() => expect(warehouseSelect).toHaveValue("A1"))
    expect(screen.queryByText("Tồn thực tế", { selector: "p" })).toBeNull()
    fireEvent.change(branchSelect, { target: { value: "B" } })
    await waitFor(() => expect(warehouseSelect).toHaveValue("B1"))
    expect(within(warehouseSelect).queryByRole("option", { name: /A1/ })).toBeNull()

    await waitFor(() => expect(get).toHaveBeenCalledWith(
      "/inventory/api/v1/stock-issues",
      withParams({ warehouseId: "B1" })
    ))
    fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu xuất" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).queryByRole("combobox", { name: "Kho *" })).toBeNull()
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Sản phẩm #1" }), {
      target: { value: "SKU-ISSUE" }
    })
    fireEvent.click(within(dialog).getByRole("option", { name: /Sản phẩm xuất kho.*SKU-ISSUE/ }))
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: /Số lượng/ }), {
      target: { value: "2" }
    })
    fireEvent.submit(dialog.querySelector("form")!)

    await waitFor(() => expect(post).toHaveBeenCalledWith(
      "/inventory/api/v1/stock-issues",
      expect.objectContaining({
        warehouseId: "B1",
        items: [expect.objectContaining({ skuId: issueVariant.variantId, qty: "2.000" })]
      }),
      expect.objectContaining({ headers: expect.objectContaining({ "Idempotency-Key": expect.any(String) }) })
    ))
  })

  it("scopes transfers to the selected branch warehouse and keeps cross-branch destinations", async () => {
    route.tab = "transfers"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B")] })
    const transferVariant = variant("transfer-sku", "SKU-TRANSFER", "Sản phẩm chuyển kho")
    vi.mocked(listActiveVariants).mockResolvedValue([transferVariant])
    const transferWarehouses = [
      warehouse("A1", "A", true),
      warehouse("A2", "A", false),
      warehouse("B1", "B", true)
    ]
    const get = vi.mocked(gatewayClient.get)
    const post = vi.mocked(gatewayClient.post)
    post.mockResolvedValue({ data: {} } as never)
    get.mockImplementation(async (url, config) => {
      if (url.endsWith("/warehouses")) {
        const branchId = config?.params?.branchId
        return {
          data: branchId
            ? transferWarehouses.filter((item) => item.branchId === branchId)
            : transferWarehouses
        }
      }
      if (url.endsWith("/stock-transfers")) return { data: [] }
      throw new Error(`Unexpected transfer request: ${url}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const branchSelect = screen.getByRole("combobox", { name: /Chi nhánh/ })
    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    await waitFor(() => expect(warehouseSelect).toHaveValue("A1"))
    expect(screen.queryByText("Tồn thực tế", { selector: "p" })).toBeNull()
    fireEvent.change(branchSelect, { target: { value: "B" } })
    await waitFor(() => expect(warehouseSelect).toHaveValue("B1"))
    expect(within(warehouseSelect).queryByRole("option", { name: /A1/ })).toBeNull()
    await waitFor(() => expect(get).toHaveBeenCalledWith(
      "/inventory/api/v1/stock-transfers",
      withParams({ warehouseId: "B1" })
    ))

    fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu chuyển" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).queryByRole("combobox", { name: "Kho xuất *" })).toBeNull()
    const destination = within(dialog).getByRole("combobox", { name: "Kho nhận *" })
    expect(within(destination).getByRole("option", { name: /A2/ })).toBeVisible()
    expect(within(destination).queryByRole("option", { name: /B1/ })).toBeNull()
    fireEvent.change(destination, { target: { value: "A2" } })
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Sản phẩm #1" }), {
      target: { value: "SKU-TRANSFER" }
    })
    fireEvent.click(within(dialog).getByRole("option", { name: /Sản phẩm chuyển kho.*SKU-TRANSFER/ }))
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: /Số lượng/ }), {
      target: { value: "3" }
    })
    fireEvent.submit(dialog.querySelector("form")!)

    await waitFor(() => expect(post).toHaveBeenCalledWith(
      "/inventory/api/v1/stock-transfers",
      expect.objectContaining({
        fromWarehouseId: "B1",
        toWarehouseId: "A2",
        items: [expect.objectContaining({ skuId: transferVariant.variantId, qty: "3.000" })]
      })
    ))
  })

  it("scopes stocktakes and creates the count document for the selected branch warehouse", async () => {
    route.tab = "stocktakes"
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B")] })
    vi.mocked(listActiveVariants).mockResolvedValue([])
    const stocktakeWarehouses = [
      warehouse("A1", "A", true),
      warehouse("B1", "B", true)
    ]
    const get = vi.mocked(gatewayClient.get)
    const post = vi.mocked(gatewayClient.post)
    post.mockResolvedValue({ data: {} } as never)
    get.mockImplementation(async (url, config) => {
      if (url.endsWith("/warehouses")) {
        const branchId = config?.params?.branchId
        return {
          data: branchId
            ? stocktakeWarehouses.filter((item) => item.branchId === branchId)
            : stocktakeWarehouses
        }
      }
      if (url.endsWith("/stocktakes")) return { data: [] }
      throw new Error(`Unexpected stocktake request: ${url}`)
    })

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><InventoryPage /></QueryClientProvider>)

    const branchSelect = screen.getByRole("combobox", { name: /Chi nhánh/ })
    const warehouseSelect = screen.getByRole("combobox", { name: /Kho thao tác/ })
    await waitFor(() => expect(warehouseSelect).toHaveValue("A1"))
    expect(screen.queryByText("Tồn thực tế", { selector: "p" })).toBeNull()
    fireEvent.change(branchSelect, { target: { value: "B" } })
    await waitFor(() => expect(warehouseSelect).toHaveValue("B1"))
    await waitFor(() => expect(get).toHaveBeenCalledWith(
      "/inventory/api/v1/stocktakes",
      withParams({ warehouseId: "B1" })
    ))

    fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu kiểm" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).queryByRole("combobox", { name: "Kho *" })).toBeNull()
    fireEvent.submit(dialog.querySelector("form")!)

    await waitFor(() => expect(post).toHaveBeenCalledWith(
      "/inventory/api/v1/stocktakes",
      expect.objectContaining({ warehouseId: "B1" })
    ))
  })
})
