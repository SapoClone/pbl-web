import { describe, expect, it, vi } from "vitest"
import { gatewayClient } from "@/api/axios"
import { listActiveVariants } from "./variants"

vi.mock("@/api/axios", () => ({ gatewayClient: { get: vi.fn() } }))

describe("listActiveVariants", () => {
  it("loads every page, not only the first 100", async () => {
    vi.mocked(gatewayClient.get).mockImplementation((async (url: string, config?: { params: { page: number } }) => {
      if (url.endsWith("/products")) return { data: { items: [] } }
      const page = config!.params.page
      return { data: { data: [{ variantId: `v${page}` }], pagination: { currentPage: page, totalPages: 3, totalRecords: 3 } } }
    }) as never)

    expect((await listActiveVariants()).map((item) => item.variantId)).toEqual(["v1", "v2", "v3"])
  })
})
