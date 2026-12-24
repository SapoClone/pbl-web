import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as productsApi from "@/api/catalog/products"
import type { CatalogProduct, CatalogVariantRow } from "@/api/catalog/products"
import { ProductCombosPanel } from "./ProductCombosPanel"
import * as stockApi from "@/api/inventory/stock"
import { queryClient } from "@/api/tanstack-query"
import { ProductsPage, fetchProductsBundle } from "./ProductsPage"
import { ProductsTable } from "./ProductsTable"

vi.mock("@/api/catalog/products", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/catalog/products")>()
  return {
    ...original,
    listCategories: vi.fn(),
    listBrands: vi.fn(),
    listCatalogProducts: vi.fn(),
    listProductVariants: vi.fn(),
    listComboItems: vi.fn(),
    listCatalogProductVariants: vi.fn()
  }
})
vi.mock("@/api/catalog/variants", () => ({ listActiveVariants: vi.fn().mockResolvedValue([]) }))
vi.mock("@/api/inventory/stock", () => ({ listAllStockLevels: vi.fn() }))
vi.mock("./PriceListsPanel", () => ({ PriceListsPanel: () => <p>Nội dung bảng giá</p> }))
vi.mock("@/api/integration", () => ({ listSkuMappings: vi.fn().mockResolvedValue([]) }))

const product = (id: string, name: string, isCombo = false): CatalogProduct => ({
  id,
  categoryId: null,
  brandId: null,
  name,
  description: null,
  baseUnit: "Cái",
  isCombo,
  status: "ACTIVE",
  images: [],
  version: 1,
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z"
})

const variant = (productId: string, skuCode: string, price: number, barcode: string | null = null): CatalogVariantRow => ({
  variantId: `v-${skuCode}`,
  productId,
  name: skuCode,
  label: null,
  skuCode,
  barcode,
  imageUrl: null,
  category: null,
  price,
  avgCostPrice: null,
  status: "active"
})

const variantPage = (data: CatalogVariantRow[], currentPage: number, totalPages: number) => ({
  data,
  pagination: { currentPage, totalPages, totalRecords: data.length }
})

const stockRow = (variantId: string, available: number, minQuantity: number | null = null) =>
  ({ variantId, available, minQuantity, branchId: "b1" }) as stockApi.StockLevel

beforeEach(() => {
  vi.clearAllMocks()
  queryClient.clear()
  vi.mocked(stockApi.listAllStockLevels).mockResolvedValue([])
})

describe("products bundle", () => {
  beforeEach(() => {
    vi.mocked(productsApi.listCategories).mockResolvedValue([])
    vi.mocked(productsApi.listBrands).mockResolvedValue([])
    vi.mocked(productsApi.listCatalogProducts).mockResolvedValue({
      items: [product("p1", "Cà phê Arabica"), product("p2", "Trà đào")],
      page: 1,
      limit: 100,
      total: 2,
      nextCursor: null
    })
  })

  it("fills sku, variant count and price from the variants of every page", async () => {
    vi.mocked(productsApi.listProductVariants).mockImplementation(async (params) =>
      params?.page === 2
        ? variantPage([variant("p1", "CF-ARA-1000", 350000, "893001"), variant("p2", "TEA-01", 58500)], 2, 2)
        : variantPage([variant("p1", "CF-ARA-250", 190500)], 1, 2)
    )

    const { products } = await fetchProductsBundle()
    const coffee = products.find((p) => p.id === "p1")!

    expect(coffee.sku).toBe("CF-ARA-250")
    expect(coffee.skuCodes).toEqual(["CF-ARA-250", "CF-ARA-1000"])
    expect(coffee.barcodes).toEqual(["893001"])
    expect(coffee.variantCount).toBe(2)
    expect(coffee.retailPrice).toBe(190500)
    expect(products.find((p) => p.id === "p2")?.retailPrice).toBe(58500)
  })

  it("searches the table by any variant SKU or barcode", async () => {
    vi.mocked(productsApi.listProductVariants).mockResolvedValue(
      variantPage([variant("p1", "CF-ARA-250", 190000), variant("p1", "CF-ARA-1000", 350000, "893001"), variant("p2", "TEA-01", 58500)], 1, 1)
    )
    const { products } = await fetchProductsBundle()
    render(<ProductsTable products={products} />)
    const search = screen.getByPlaceholderText("Tìm tên sản phẩm, mã SKU...")

    fireEvent.change(search, { target: { value: "cf-ara-1000" } })
    expect(screen.getByText("Cà phê Arabica")).toBeTruthy()
    expect(screen.queryByText("Trà đào")).toBeNull()

    fireEvent.change(search, { target: { value: "893001" } })
    expect(screen.getByText("Cà phê Arabica")).toBeTruthy()
    expect(screen.queryByText("Trà đào")).toBeNull()
  })
})

describe("products bundle stock", () => {
  beforeEach(() => {
    vi.mocked(productsApi.listCategories).mockResolvedValue([])
    vi.mocked(productsApi.listBrands).mockResolvedValue([])
    vi.mocked(productsApi.listCatalogProducts).mockResolvedValue({
      items: [product("p1", "Cà phê Arabica"), product("p2", "Trà đào"), product("c1", "Combo quà", true)],
      page: 1, limit: 100, total: 3, nextCursor: null
    })
    vi.mocked(productsApi.listProductVariants).mockResolvedValue(
      variantPage([variant("p1", "A1", 190000), variant("p1", "A2", 350000), variant("p2", "T1", 58500), variant("c1", "C1", 200000)], 1, 1)
    )
  })

  it("gives every product its real stock and price range, and leaves combos without a stock level", async () => {
    vi.mocked(stockApi.listAllStockLevels).mockResolvedValue([stockRow("v-A1", 12), stockRow("v-A2", 0)])
    const { products, stockFailed } = await fetchProductsBundle()
    expect(stockFailed).toBe(false)
    expect(products[0].stockInfo).toEqual({ available: 12, level: "low", outCount: 1, variantCount: 2 })
    expect(products[0].priceRange).toEqual([190000, 350000])
    expect(products[1].stockInfo?.level).toBe("out")
    expect(products[2].stockInfo).toBeNull()
  })

  it("reports a failed stock request instead of zero stock", async () => {
    vi.mocked(stockApi.listAllStockLevels).mockRejectedValue(new Error("503"))
    const { products, stockFailed } = await fetchProductsBundle()
    expect(stockFailed).toBe(true)
    expect(products[0].stockInfo).toBeNull()
  })

  it("shows each variant's stock when a row is opened, and only then loads the variant details", async () => {
    vi.mocked(stockApi.listAllStockLevels).mockResolvedValue([stockRow("v-A1", 12), stockRow("v-A2", 0)])
    const detail = (id: string, skuCode: string) => ({
      id, productId: "p1", skuCode, barcode: null, name: skuCode, basePrice: 190000, weight: null, imageUrl: null,
      isDefault: false, status: "ACTIVE" as const, version: 1, combinationSignature: "", createdAt: "", updatedAt: "", attributes: []
    })
    vi.mocked(productsApi.listCatalogProductVariants).mockResolvedValue([detail("v-A1", "A1"), detail("v-A2", "A2")])
    render(<ProductsPage />)
    const open = await screen.findByRole("button", { name: "Xem biến thể của Cà phê Arabica" })
    expect(productsApi.listCatalogProductVariants).not.toHaveBeenCalled()
    fireEvent.click(open)
    const outRow = await screen.findByTestId("variant-A2")
    expect(within(outRow).getByText("Hết hàng")).toBeTruthy()
    expect(within(screen.getByTestId("variant-A1")).getByText("12")).toBeTruthy()
    expect(productsApi.listCatalogProductVariants).toHaveBeenCalledTimes(1)
  })

  it("offers a retry when the variants of a row cannot be loaded", async () => {
    vi.mocked(productsApi.listCatalogProductVariants).mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce([])
    render(<ProductsPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Xem biến thể của Trà đào" }))
    fireEvent.click(await screen.findByRole("button", { name: "Tải lại biến thể" }))
    expect(await screen.findByText("Sản phẩm chưa có biến thể.")).toBeTruthy()
  })

  it("reports a tab change so that a reload stays on it", async () => {
    const onTabChange = vi.fn()
    render(<ProductsPage onTabChange={onTabChange} />)
    fireEvent.click(await screen.findByRole("tab", { name: "Bảng giá" }))
    expect(onTabChange).toHaveBeenCalledWith("price-lists")
  })

  it("asks for fresh stock each time the page opens, not the copy cached for five minutes", async () => {
    const first = render(<ProductsPage />)
    await screen.findByText("Cà phê Arabica")
    first.unmount()
    vi.mocked(stockApi.listAllStockLevels).mockResolvedValue([stockRow("v-T1", 77)])
    render(<ProductsPage />)
    expect(await screen.findByText("77")).toBeTruthy()
  })

  it("shows one section at a time and opens the one the link asks for", async () => {
    const { rerender } = render(<ProductsPage />)
    await screen.findByText("Trà đào")
    expect(screen.queryByText("Nội dung bảng giá")).toBeNull()
    rerender(<ProductsPage requestedTab="price-lists" />)
    expect(screen.getByText("Nội dung bảng giá")).toBeTruthy()
    expect(screen.queryByText("Trà đào")).toBeNull()
  })
})

describe("combo panel", () => {
  const renderPanel = (retailPrice?: number) => {
    vi.mocked(productsApi.listComboItems).mockResolvedValue([
      {
        id: "i1",
        comboProductId: "c1",
        childVariantId: "v1",
        childProductId: "p1",
        skuCode: "CF-ARA-250",
        variantName: "Cà phê 250g",
        basePrice: 190000,
        imageUrl: null,
        quantity: 1,
        lineTotal: 190000,
        sortOrder: 0
      }
    ])
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
          <ProductCombosPanel
            products={[{ id: "c1", name: "Combo quà", sku: "", isCombo: true, category: "Khác", retailPrice, stock: 0, price: "—", state: "Đang bán" }]}
            categories={[]}
            brands={[]}
            onReloadProducts={async () => {}}
          />
      </QueryClientProvider>
    )
  }

  it("shows the combo price taken from the bundle, not 0", async () => {
    vi.mocked(productsApi.listCatalogProducts).mockResolvedValue({ items: [product("c1", "Combo quà", true)], page: 1, limit: 100, total: 1, nextCursor: null })
    vi.mocked(productsApi.listCategories).mockResolvedValue([])
    vi.mocked(productsApi.listBrands).mockResolvedValue([])
    vi.mocked(productsApi.listProductVariants).mockResolvedValue(variantPage([variant("c1", "CB-1", 190000)], 1, 1))
    const { products } = await fetchProductsBundle()
    expect(products[0].retailPrice).toBe(190000)
    renderPanel(products[0].retailPrice)
    expect(await screen.findByText(/Giá Combo: 190\.000/)).toBeTruthy()
    expect(screen.queryByText(/-100%/)).toBeNull()
  })

  it("accepts whole-VND amounts in the combo price input", async () => {
    renderPanel(190000)
    fireEvent.click(await screen.findByRole("button", { name: /Tạo gói Combo mới/ }))
    const input = (await screen.findByLabelText(/Giá bán trọn gói Combo/)) as HTMLInputElement
    expect(input.step).toBe("1")
    await waitFor(() => expect(input.checkValidity()).toBe(true))
    fireEvent.change(input, { target: { value: "190500" } })
    expect(input.checkValidity()).toBe(true)
  })
})
