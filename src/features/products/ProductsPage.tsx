import { useEffect, useState } from "react"
import { Boxes, Package, Tag } from "lucide-react"
import { DashboardHeader } from "@/shared/dashboard/DashboardHeader"
import { products as demoDefaultProducts } from "@/shared/dashboard/dashboard.mock"
import { ProductsTable } from "./ProductsTable"
import { ProductCreateForm } from "./ProductCreateForm"
import { ProductCatalogManagement } from "./ProductCatalogManagement"
import { ProductEditForm } from "./ProductEditForm"
import { ProductVariantCreateForm } from "./ProductVariantCreateForm"
import { ProductVariantList } from "./ProductVariantList"
import { PriceListsPanel } from "./PriceListsPanel"
import { ProductCombosPanel } from "./ProductCombosPanel"
import { Button } from "@/components/ui/button"
import { SegmentedTabs } from "@/components/ui/micro-ux"
import type { Product } from "@/shared/dashboard/dashboard.types"
import { stockByVariant, stockStateOf, summarizeProductStock, type VariantStock } from "./productStock"
import { listAllStockLevels } from "@/api/inventory/stock"
import {
  createCatalogProduct,
  createCatalogVariant,
  listCatalogProductVariants,
  createCatalogAttribute,
  createCatalogAttributeValue,
  createCatalogBrand,
  createCatalogCategory,
  deleteCatalogProduct,
  deleteCatalogVariant,
  deleteCatalogBrand,
  deleteCatalogCategory,
  listBrands,
  listCategories,
  listCatalogAttributes,
  listCatalogProducts,
  listProductVariants,
  type CatalogVariantRow,
  listCatalogProductAttributes,
  replaceCatalogProductAttributes,
  updateCatalogProduct,
  updateCatalogProductStatus,
  updateCatalogVariant,
  updateCatalogVariantStatus,
  updateCatalogBrand,
  updateCatalogCategory,
  type CatalogBrand,
  type CatalogCategory,
  type CatalogProductAttribute,
  type CatalogVariant,
  type CreateCatalogBrandInput,
  type CreateCatalogCategoryInput,
  type CreateCatalogProductInput
} from "@/api/catalog/products"
import { listSkuMappings } from "@/api/integration"
import { queryClient } from "@/api/tanstack-query"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

const normalizeWeight = (weight: string) => {
  const trimmedWeight = weight.trim()
  return trimmedWeight.includes(".")
    ? trimmedWeight.replace(/0+$/, "").replace(/\.$/, "")
    : trimmedWeight
}

const normalizeAttributeName = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase()

const catalogErrorMessage = (error: unknown): string | null => {
  if (typeof error !== "object" || error === null) return null
  const response = (error as { response?: unknown }).response
  if (typeof response !== "object" || response === null) return null
  const data = (response as { data?: unknown }).data
  if (typeof data !== "object" || data === null) return null
  const message = (data as { message?: unknown }).message
  if (typeof message === "string") return message
  return Array.isArray(message) ? message.filter((item): item is string => typeof item === "string").join(" ") || null : null
}

const VARIANT_PAGE_SIZE = 100

// The product list API carries no variant data, and its `q` only matches the product name. Variants are
// fetched page by page (limit max 100) so SKU/barcode search and the price work on any catalog size.
const fetchAllVariantRows = async (): Promise<CatalogVariantRow[]> => {
  const params = { limit: VARIANT_PAGE_SIZE, sort: "createdAt", order: "ASC" } as const
  const first = await listProductVariants({ ...params, page: 1 })
  const totalPages = first.pagination?.totalPages ?? 1
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) => listProductVariants({ ...params, page: index + 2 }))
  )
  return [first, ...rest].flatMap((page) => page.data ?? [])
}

const fetchAllProducts = async () => {
  const first = await listCatalogProducts({ limit: VARIANT_PAGE_SIZE, page: 1 })
  const totalPages = Math.ceil((first.total ?? 0) / VARIANT_PAGE_SIZE)
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
      listCatalogProducts({ limit: VARIANT_PAGE_SIZE, page: index + 2 })
    )
  )
  return [first, ...rest].flatMap((page) => page.items ?? [])
}

type ProductsBundle = {
  categories: CatalogCategory[]
  brands: CatalogBrand[]
  products: Product[]
  /** null when the stock request failed */
  variantStock: Map<string, VariantStock> | null
  stockFailed: boolean
}

type ProductsTab = "catalog" | "price-lists" | "combos"

const toTab = (value?: string | null): ProductsTab =>
  value === "price-lists" || value === "combos" ? value : "catalog"

/** The demo store has no stock API: its rows carry the quantity and the level in `state`. */
const demoProducts: Product[] = demoDefaultProducts.map((product) => ({
  ...product,
  state: "Đang bán",
  stockInfo: {
    available: product.stock,
    level: product.state === "Sắp hết hàng" ? "low" : stockStateOf(product.stock, null),
    outCount: product.stock > 0 ? 0 : 1,
    variantCount: 1
  }
}))

export const fetchProductsBundle = async (): Promise<ProductsBundle> => {
  const [loadedCategories, loadedBrands, response, skuMappings, variantRows, variantStock] = await Promise.all([
    listCategories().catch(() => [] as CatalogCategory[]),
    listBrands().catch(() => [] as CatalogBrand[]),
    fetchAllProducts(),
    queryClient.fetchQuery({ queryKey: ["integration-sku-mappings", ""], queryFn: () => listSkuMappings() }).catch(() => []),
    fetchAllVariantRows().catch(() => null),
    listAllStockLevels().then(stockByVariant).catch(() => null)
  ])

  const variantsByProductId = new Map<string, CatalogVariantRow[]>()
  for (const variant of variantRows ?? []) {
    variantsByProductId.set(variant.productId, [...(variantsByProductId.get(variant.productId) ?? []), variant])
  }

  const categoryNames = new Map(loadedCategories.map((item) => [item.id, item.name]))
  const brandNames = new Map(loadedBrands.map((item) => [item.id, item.name]))

  const lazadaByProduct = new Map<string, number>()
  const wooByProduct = new Map<string, number>()
  for (const m of skuMappings) {
    if (!m.internalProductId) continue
    if (m.provider === "LAZADA") {
      lazadaByProduct.set(m.internalProductId, (lazadaByProduct.get(m.internalProductId) ?? 0) + 1)
    } else if (m.provider === "WOOCOMMERCE") {
      wooByProduct.set(m.internalProductId, (wooByProduct.get(m.internalProductId) ?? 0) + 1)
    }
  }

  const mappedProducts: Product[] = response.map((row) => {
    const variants = variantsByProductId.get(row.id) ?? []
    const defaultVariant = variants[0]
    const onSale = variants.filter((variant) => variant.status === "active")
    const prices = (onSale.length > 0 ? onSale : variants).map((variant) => variant.price)
    const stockInfo = variantStock && variantRows && !row.isCombo ? summarizeProductStock(variants, variantStock) : null
    return {
      id: row.id,
      name: row.name,
      sku: defaultVariant?.skuCode ?? "",
      skuCodes: variants.map((variant) => variant.skuCode),
      barcodes: variants.flatMap((variant) => (variant.barcode ? [variant.barcode] : [])),
      retailPrice: defaultVariant?.price,
      costPrice: defaultVariant?.avgCostPrice ?? undefined,
      category: row.categoryId ? categoryNames.get(row.categoryId) ?? "Chưa phân loại" : "Chưa phân loại",
      categoryId: row.categoryId ?? undefined,
      brand: row.brandId ? brandNames.get(row.brandId) : undefined,
      brandId: row.brandId ?? undefined,
      description: row.description ?? undefined,
      version: row.version,
      isCombo: Boolean(row.isCombo),
      catalogStatus: row.status,
      unit: row.baseUnit,
      images: row.images,
      imageUrls: row.images.map((image) => image.url),
      variantCount: variants.length,
      lazadaSkuCount: lazadaByProduct.get(row.id) ?? 0,
      wooSkuCount: wooByProduct.get(row.id) ?? 0,
      priceRange: prices.length > 0 ? [Math.min(...prices), Math.max(...prices)] : undefined,
      stockInfo,
      stock: stockInfo?.available ?? 0,
      price: "—",
      state: row.status === "ACTIVE" ? "Đang bán" : row.status === "DRAFT" ? "Lưu nháp" : row.status === "INACTIVE" ? "Ngừng kinh doanh" : "Đã lưu trữ"
    }
  })

  return {
    categories: loadedCategories,
    brands: loadedBrands,
    products: mappedProducts,
    variantStock,
    stockFailed: variantStock === null || variantRows === null
  }
}

export function ProductsPage({
  requestedTab,
  onTabChange
}: {
  requestedTab?: string | null
  onTabChange?: (tab: ProductsTab) => void
} = {}) {
  const [tab, setTab] = useState<ProductsTab>(() => toTab(requestedTab))
  useEffect(() => setTab(toTab(requestedTab)), [requestedTab])
  const isDemo = useStoreAuth((s) => Boolean(s.tokens?.isDemo))
  const cachedBundle = queryClient.getQueryData<ProductsBundle>(["catalog-products-bundle"])
  const [showCreate, setShowCreate] = useState(false)
  const [showCatalogManagement, setShowCatalogManagement] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [variantProduct, setVariantProduct] = useState<Product | null>(null)
  const [variantsByProduct, setVariantsByProduct] = useState<Record<string, CatalogVariant[] | null>>({})
  const [products, setProducts] = useState<Product[]>(
    cachedBundle?.products ?? (isDemo ? demoProducts : [])
  )
  const [categories, setCategories] = useState<CatalogCategory[]>(cachedBundle?.categories ?? [])
  const [brands, setBrands] = useState<CatalogBrand[]>(cachedBundle?.brands ?? [])
  const [attributes, setAttributes] = useState<CatalogProductAttribute[]>([])
  const [variantStock, setVariantStock] = useState(cachedBundle?.variantStock ?? null)
  const [stockFailed, setStockFailed] = useState(cachedBundle?.stockFailed ?? false)
  const [loading, setLoading] = useState(!cachedBundle && !isDemo)
  const [error, setError] = useState("")

  // Stock moves with every sale, so the cached bundle is only shown while a fresh one loads.
  const loadProducts = async () => {
    const bundle = await queryClient.fetchQuery({
      queryKey: ["catalog-products-bundle"],
      queryFn: fetchProductsBundle,
      staleTime: 0
    })
    setCategories(bundle.categories)
    setBrands(bundle.brands)
    setProducts(bundle.products)
    setVariantStock(bundle.variantStock)
    setStockFailed(bundle.stockFailed)
  }

  /** Price range, variant count and stock of the row follow a variant change; the change itself is already saved. */
  const refreshRows = () => {
    void loadProducts().catch(() => setError("Đã lưu, nhưng không tải lại được danh sách sản phẩm."))
  }

  const handleUpdated = async (id: string, input: Parameters<typeof updateCatalogProduct>[1], status: Product["catalogStatus"]): Promise<void> => {
    const updated = await updateCatalogProduct(id, input)
    const result = status && status !== updated.status
      ? await updateCatalogProductStatus(id, status, updated.version)
      : updated
    await loadProducts()
    setEditingProduct(null)
    void result
  }

  useEffect(() => {
    if (isDemo) {
      setLoading(false)
      return
    }
    let active = true
    if (!cachedBundle) setLoading(true)
    loadProducts()
      .catch(() => {
        if (active) setError("Không thể tải dữ liệu sản phẩm.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isDemo])

  const handleCreated = async (input: CreateCatalogProductInput) => {
    try {
      await createCatalogProduct(input)
      await loadProducts()
      setError("")
    } catch {
      throw new Error("Không thể tạo sản phẩm. Vui lòng kiểm tra quyền và dữ liệu nhập.")
    }
  }

  const handleVariantCreated = async (productId: string, input: Parameters<typeof createCatalogVariant>[1]) => {
    try {
      const created = await createCatalogVariant(productId, input)
      setVariantProduct(null)
      setVariantsByProduct((current) => ({
        ...current,
        [productId]: [...(current[productId] ?? []), created]
      }))
      refreshRows()
      setError("")
    } catch (error) {
      const message = catalogErrorMessage(error)
      if (message) throw new Error(message)
      throw new Error("Không thể tạo biến thể. Vui lòng kiểm tra SKU, mã vạch và dữ liệu nhập.")
    }

  }

  const handleVariantUpdated = async (variant: CatalogVariant, input: {
    name: string
    skuCode: string
    barcode: string
    basePrice: number
    weight: string
    imageUrl: string
    attributeValues: Record<string, string>
    status: CatalogVariant["status"]
  }) => {
    try {
      const updated = await updateCatalogVariant(variant.id, {
        name: input.name.trim(),
        skuCode: input.skuCode.trim(),
        barcode: input.barcode.trim() || null,
        basePrice: input.basePrice,
        weight: normalizeWeight(input.weight) || null,
        imageUrl: input.imageUrl.trim() || null,
        version: variant.version
      })
      const result = input.status === updated.status
        ? updated
        : await updateCatalogVariantStatus(updated.id, input.status, updated.version)
      setVariantsByProduct((current) => ({
        ...current,
        [variant.productId]: (current[variant.productId] ?? []).map((item) => item.id === result.id ? result : item)
      }))
      refreshRows()
    } catch (error) {
      throw new Error(catalogErrorMessage(error) ?? "Không thể cập nhật biến thể.")
    }
  }

  const handleVariantDeleted = async (variant: CatalogVariant) => {
    try {
      await deleteCatalogVariant(variant.id)
      setVariantsByProduct((current) => ({
        ...current,
        [variant.productId]: (current[variant.productId] ?? []).filter((item) => item.id !== variant.id)
      }))
      refreshRows()
    } catch (error) {
      throw new Error(catalogErrorMessage(error) ?? "Không thể xóa biến thể.")
    }
  }

  const handleProductDeleted = async (product: Product) => {
    if (!product.id) return
    try {
      await deleteCatalogProduct(product.id)
      setProducts((current) => current.filter((item) => item.id !== product.id))
      setEditingProduct((current) => current?.id === product.id ? null : current)
      setVariantsByProduct((current) => {
        const next = { ...current }
        delete next[product.id!]
        return next
      })
      setError("")
    } catch (error) {
      setError(catalogErrorMessage(error) ?? "Không thể xóa sản phẩm.")
    }
  }

  const handleOpenVariantForm = async (product: Product) => {
    if (!product.id) {
      setError("Không xác định được sản phẩm.")
      return
    }
    try {
      setAttributes(await listCatalogProductAttributes(product.id))
      setVariantProduct(product)
      setError("")
    } catch {
      setError("Không thể tải thuộc tính của sản phẩm.")
    }
  }

  const loadVariants = async (product: Product) => {
    const productId = product.id
    if (!productId || variantsByProduct[productId]) return
    setVariantsByProduct((current) => ({ ...current, [productId]: null }))
    try {
      const variants = await listCatalogProductVariants(productId)
      setVariantsByProduct((current) => ({ ...current, [productId]: variants }))
      setError("")
    } catch (error) {
      setVariantsByProduct((current) => {
        const next = { ...current }
        delete next[productId]
        return next
      })
      setError(catalogErrorMessage(error) ?? "Không thể tải danh sách biến thể của sản phẩm.")
    }
  }

  const handleCreateAttribute = async (productId: string, name: string) => {
    const normalizedName = normalizeAttributeName(name)
    const existingProductAttribute = attributes.find((item) => normalizeAttributeName(item.name) === normalizedName)
    if (existingProductAttribute) return existingProductAttribute

    const tenantAttributes = await listCatalogAttributes()
    const attribute = tenantAttributes.find((item) => normalizeAttributeName(item.name) === normalizedName)
      ?? await createCatalogAttribute({ name })
    const updatedAttributes = await replaceCatalogProductAttributes(productId, [
      ...attributes.map((item) => item.id),
      attribute.id
    ])
    setAttributes(updatedAttributes)
    const productAttribute = updatedAttributes.find((item) => item.id === attribute.id)
    if (!productAttribute) throw new Error("Không thể gắn thuộc tính vào sản phẩm.")
    return productAttribute
  }

  const handleCreateAttributeValue = async (attributeId: string, value: string) => {
    const created = await createCatalogAttributeValue(attributeId, { value })
    setAttributes((current) => current.map((attribute) => attribute.id === attributeId
      ? { ...attribute, values: [...attribute.values, { ...created, usedByVariants: 0 }].sort((a, b) => a.value.localeCompare(b.value)) }
      : attribute))
  }

  const handleCreateCategory = async (input: CreateCatalogCategoryInput) => {
    const category = await createCatalogCategory(input)
    setCategories((current) => [...current, category].sort((a, b) => a.name.localeCompare(b.name)))
    return category
  }

  const handleCreateBrand = async (input: CreateCatalogBrandInput) => {
    const brand = await createCatalogBrand(input)
    setBrands((current) => [...current, brand].sort((a, b) => a.name.localeCompare(b.name)))
    return brand
  }

  const handleUpdateCategory = async (id: string, name: string) => {
    const category = await updateCatalogCategory(id, { name })
    setCategories((current) => current.map((item) => item.id === id ? category : item))
    return category
  }

  const handleDeleteCategory = async (id: string) => {
    await deleteCatalogCategory(id)
    setCategories((current) => current.filter((item) => item.id !== id))
  }

  const handleUpdateBrand = async (id: string, input: { name: string; description?: string }) => {
    const brand = await updateCatalogBrand(id, input)
    setBrands((current) => current.map((item) => item.id === id ? brand : item))
    return brand
  }

  const handleDeleteBrand = async (id: string) => {
    await deleteCatalogBrand(id)
    setBrands((current) => current.filter((item) => item.id !== id))
  }

  return (
    <main className="mx-auto max-w-[1520px] py-7">
      <DashboardHeader
        section="products"
        onCreate={tab === "catalog" ? () => setShowCreate(true) : undefined}
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedTabs
          ariaLabel="Phân mục quản lý Sản phẩm"
          value={tab}
          onChange={(next) => {
            setTab(next)
            onTabChange?.(next)
          }}
          tabs={[
            { value: "catalog", label: "Sản phẩm", icon: Package },
            { value: "price-lists", label: "Bảng giá", icon: Tag },
            { value: "combos", label: "Combo", icon: Boxes }
          ]}
        />
        {tab === "catalog" && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowCatalogManagement(true)}
            className="shadow-2xs rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98]"
          >
            Quản lý danh mục &amp; thương hiệu
          </Button>
        )}
      </div>

      {error && (
        <p
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          role="alert"
        >
          {error}
        </p>
      )}

      {tab === "catalog" && (
        <ProductsTable
          products={products}
          loading={loading}
          stockFailed={stockFailed}
          onRetryStock={() => void loadProducts().catch(() => setError("Không thể tải dữ liệu sản phẩm."))}
          onEdit={setEditingProduct}
          onOpenVariants={(product) => void loadVariants(product)}
          renderVariants={(product) => product.id && !(product.id in variantsByProduct) ? (
            <p className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
              Không tải được biến thể.
              <Button type="button" variant="outline" size="sm" onClick={() => void loadVariants(product)}>Tải lại biến thể</Button>
            </p>
          ) : (
            <ProductVariantList
              embedded
              product={product}
              variants={product.id ? variantsByProduct[product.id] ?? null : []}
              variantStock={product.isCombo || stockFailed ? null : variantStock}
              attributes={[]}
              onClose={() => undefined}
              onAddVariant={() => void handleOpenVariantForm(product)}
              onUpdateVariant={handleVariantUpdated}
              onDeleteVariant={handleVariantDeleted}
            />
          )}
          onDelete={handleProductDeleted}
        />
      )}

      {tab === "price-lists" && <PriceListsPanel />}

      {tab === "combos" && (
        <ProductCombosPanel
          products={products}
          categories={categories}
          brands={brands}
          onReloadProducts={() => loadProducts()}
        />
      )}

      {showCreate && (
        <ProductCreateForm
          categories={categories}
          brands={brands}
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
      {editingProduct && (
        <ProductEditForm
          product={editingProduct}
          categories={categories}
          brands={brands}
          onClose={() => setEditingProduct(null)}
          onUpdated={handleUpdated}
        />
      )}
      {variantProduct && (
        <ProductVariantCreateForm
          product={variantProduct}
          attributes={attributes}
          onCreateAttribute={handleCreateAttribute}
          onCreateAttributeValue={handleCreateAttributeValue}
          onClose={() => setVariantProduct(null)}
          onCreated={handleVariantCreated}
        />
      )}
      {showCatalogManagement && (
        <ProductCatalogManagement
          categories={categories}
          brands={brands}
          onClose={() => setShowCatalogManagement(false)}
          onCreateCategory={handleCreateCategory}
          onCreateBrand={handleCreateBrand}
          onUpdateCategory={handleUpdateCategory}
          onDeleteCategory={handleDeleteCategory}
          onUpdateBrand={handleUpdateBrand}
          onDeleteBrand={handleDeleteBrand}
        />
      )}
    </main>
  )
}
