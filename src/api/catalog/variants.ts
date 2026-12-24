import { gatewayClient } from "@/api/axios"

export type CatalogVariant = {
  variantId: string
  productId: string
  name: string
  label: string | null
  skuCode: string
  barcode: string | null
  price: number
  imageUrl?: string | null
  status: "active" | "inactive" | "archived"
}

type VariantPage = {
  data: CatalogVariant[]
  pagination: {
    currentPage: number
    totalPages: number
    totalRecords: number
  }
}

type ProductImageSummary = {
  items?: Array<{
    id: string
    images?: Array<{ url: string }>
  }>
}

const getVariantPage = async (page: number) =>
  (
    await gatewayClient.get<VariantPage>("/catalog/api/v1/variants", {
      params: {
        page,
        limit: 100,
        status: "active",
        sort: "name",
        order: "ASC"
      }
    })
  ).data

// the API returns at most 100 rows a page: stopping there would silently hide variants
const getAllVariants = async () => {
  const first = await getVariantPage(1)
  const rows = first?.data ?? []
  for (let page = 2; page <= (first?.pagination?.totalPages ?? 1); page++)
    rows.push(...(await getVariantPage(page)).data)
  return rows
}

export const listActiveVariants = async () => {
  const [rows, productsRes] = await Promise.all([
    getAllVariants(),
    gatewayClient
      .get<ProductImageSummary>("/catalog/api/v1/products", {
        params: { limit: 100 }
      })
      .catch(() => null)
  ])

  if (rows.length > 0 && productsRes?.data?.items) {
    const imgByProduct = new Map<string, string>()
    for (const p of productsRes.data.items) {
      const firstUrl = p.images?.[0]?.url
      if (firstUrl) imgByProduct.set(p.id, firstUrl)
    }
    return rows.map((r) => ({
      ...r,
      imageUrl: r.imageUrl ?? imgByProduct.get(r.productId) ?? null
    }))
  }
  return rows
}
