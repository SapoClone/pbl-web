import { beforeEach, describe, expect, it, vi } from "vitest"

const get = vi.fn()
vi.mock("@/api/axios", () => ({
  gatewayClient: { get: (...args: unknown[]) => get(...args) }
}))

import { listPurchaseOrderDirectory, listSupplierDirectory } from "./procurement"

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

describe("supplier directory API", () => {
  it("requests a 10-record page with the supplier search query", async () => {
    await listSupplierDirectory({ page: 2, limit: 10, q: "NCC-01" })

    expect(get).toHaveBeenCalledWith(
      "/inventory/api/v1/suppliers/directory",
      { params: { page: 2, limit: 10, q: "NCC-01" } }
    )
  })
})
