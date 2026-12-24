import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { ChannelsPage } from "./ChannelsPage"
import { DEMO_CONNECTIONS } from "./channels.demo"

const woo = DEMO_CONNECTIONS.find((c) => c.provider === "WOOCOMMERCE")!
const { list, remove } = vi.hoisted(() => ({ list: vi.fn(), remove: vi.fn() }))

vi.mock("@/api/integration", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/integration")>()),
  getIntegrationHealth: vi.fn(async () => ({ status: "ok" })),
  listChannelConnections: list,
  removeChannelConnection: remove,
  listSkuMappings: vi.fn(async () => []),
  listSyncJobs: vi.fn(async () => []),
  listSyncConflicts: vi.fn(async () => []),
  listReconciliationRuns: vi.fn(async () => [])
}))
vi.mock("@/api/catalog/variants", () => ({ listActiveVariants: vi.fn(async () => []) }))
vi.mock("@/api/inventory/warehouses", () => ({ listWarehouses: vi.fn(async () => []) }))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn(async () => []) }))

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ChannelsPage />
    </QueryClientProvider>
  )

describe("Channels page: remove a disconnected shop", () => {
  beforeEach(() => {
    remove.mockReset().mockResolvedValue(undefined)
    useStoreAuth.setState({
      tokens: { userId: "u1", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [], isDemo: false }
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("asks first, then removes it", async () => {
    list.mockResolvedValue([{ ...woo, status: "DISCONNECTED" }])
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true)
    renderPage()
    const button = await screen.findByRole("button", { name: "Xóa" })
    fireEvent.click(button)
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(button)
    await waitFor(() => expect(remove).toHaveBeenCalledWith(woo.id))
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it("offers no remove button for a live shop", async () => {
    list.mockResolvedValue([{ ...woo, status: "CONNECTED" }])
    renderPage()
    await screen.findByRole("button", { name: /Cập nhật key/ })
    expect(screen.queryByRole("button", { name: "Xóa" })).toBeNull()
  })

  it("counts connected shops without looking like a limit", async () => {
    list.mockResolvedValue([{ ...woo, status: "DISCONNECTED" }])
    renderPage()
    await screen.findByText("Trên tổng 1 gian hàng")
    expect(screen.queryByText("0 / 1")).toBeNull()
  })
})
