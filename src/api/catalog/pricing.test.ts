import { afterEach, describe, expect, it, vi } from "vitest"
import { gatewayClient } from "@/api/axios"
import { resolveVariantPrice } from "./pricing"

vi.mock("@/api/axios", () => ({
  gatewayClient: { get: vi.fn() }
}))

describe("catalog variant pricing", () => {
  afterEach(() => { vi.clearAllMocks() })

  it("resolves a variant price for the selected branch", async () => {
    vi.mocked(gatewayClient.get).mockResolvedValue({ data: { amount: 95000 } } as never)

    await expect(resolveVariantPrice("variant-1", "branch-1")).resolves.toBe(95000)
    expect(gatewayClient.get).toHaveBeenCalledWith(
      "/catalog/api/v1/variants/variant-1/price",
      { params: { branchId: "branch-1" } }
    )
  })
})
