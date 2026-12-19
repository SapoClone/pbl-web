import { beforeEach, describe, expect, it, vi } from "vitest"

const get = vi.fn()
vi.mock("@/api/axios", () => ({
  gatewayClient: { get: (...args: unknown[]) => get(...args) }
}))

import { listPurchaseOrderDirectory } from "./procurement"

beforeEach(() => {
  get.mockReset()
  get.mockResolvedValue({ data: { data: [], pagination: {} } })
})

describe("purchase-order directory API", () => {
  it("requests a 10-record page with search and status filters", async () => {
    await listPurchaseOrderDirectory({
      page: 3,
      limit: 10,
      q: "PO-12",
      status: "partially_received"
    })

    expect(get).toHaveBeenCalledWith(
      "/inventory/api/v1/purchase-orders/directory",
      {
        params: {
          page: 3,
          limit: 10,
          q: "PO-12",
          status: "partially_received"
        }
      }
    )
  })
})
