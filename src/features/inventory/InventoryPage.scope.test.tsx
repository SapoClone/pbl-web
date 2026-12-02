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
vi.mock("@/api/axios", () => ({ gatewayClient: { get: vi.fn(), put: vi.fn() } }))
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

  it("uses the selected warehouse for balances, metrics and CSV and opens cross-warehouse SKU details", async () => {
    vi.mocked(listBranches).mockResolvedValue({ data: [branch("A"), branch("B"), branch("C")] })
    vi.mocked(listActiveVariants).mockResolvedValue([])

    const warehouses = [
      warehouse("A2", "A", false), warehouse("A1", "A", true),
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
    const updatedMainRow = screen.getByText("Sản phẩm chung").closest("tr")!
    expect(within(updatedMainRow).getByRole("cell", { name: "23" })).toBeVisible()
    expect(within(updatedMainRow).getByRole("cell", { name: "6" })).toBeVisible()
    expect(within(updatedMainRow).getByRole("cell", { name: /37\s*₫/ })).toBeVisible()
    expect(within(updatedMainRow).getByRole("cell", { name: /851\s*₫/ })).toBeVisible()
    const tableSearch = screen.getByRole("textbox", { name: /Tìm trong bảng tồn kho/ })
    fireEvent.change(tableSearch, { target: { value: "SKU-LAST" } })
    expect(await screen.findByText("Sản phẩm trang hai")).toBeVisible()
    expect(screen.queryByText("Sản phẩm chung")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa tìm kiếm" }))
    expect(await screen.findByText("Sản phẩm chung")).toBeVisible()
    const levelFilter = screen.getByRole("combobox", { name: "Trạng thái" })
    expect(within(screen.getByRole("combobox", { name: "Sắp xếp theo" })).getByRole("option", { name: "Giá vốn BQ" })).toBeVisible()
    fireEvent.change(levelFilter, { target: { value: "out_of_stock" } })
    expect(await screen.findByText("Sản phẩm chỉ có định mức")).toBeVisible()
    expect(screen.queryByText("Sản phẩm chung")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Xóa bộ lọc" }))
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
})
