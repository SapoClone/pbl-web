import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { ChannelsPage } from "./ChannelsPage"
import { DEMO_CONNECTIONS } from "./channels.demo"

const wooConnection = DEMO_CONNECTIONS.find((c) => c.provider === "WOOCOMMERCE")!

const { triggerInventorySync } = vi.hoisted(() => ({
  triggerInventorySync: vi.fn()
}))

vi.mock("@/api/integration", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/integration")>()),
  getIntegrationHealth: vi.fn(async () => ({ status: "ok" })),
  listChannelConnections: vi.fn(async () => [wooConnection]),
  listSkuMappings: vi.fn(async () => []),
  listSyncJobs: vi.fn(async () => []),
  listSyncConflicts: vi.fn(async () => []),
  listReconciliationRuns: vi.fn(async () => []),
  triggerInventorySync
}))
vi.mock("@/api/catalog/variants", () => ({
  listActiveVariants: vi.fn(async () => [])
}))
vi.mock("@/api/inventory/warehouses", () => ({
  listWarehouses: vi.fn(async () => [])
}))
vi.mock("@/api/platform/branches", () => ({
  listBranches: vi.fn(async () => [])
}))

describe("Channels page: inventory push", () => {
  beforeEach(() => {
    triggerInventorySync.mockReset()
    triggerInventorySync.mockResolvedValue({
      job: { id: "j1", code: "JOB000042", status: "PENDING" },
      deduplicated: false
    })
    useStoreAuth.setState({
      tokens: {
        userId: "u1",
        accessToken: "token",
        refreshToken: "refresh",
        tokenExpires: Date.now() + 3600_000,
        tenantId: "00000000-0000-4000-8000-000000000001",
        tenants: [],
        isDemo: false
      }
    })
  })

  it("queues the push for the background worker instead of waiting for the shop", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    })
    render(
      <QueryClientProvider client={queryClient}>
        <ChannelsPage />
      </QueryClientProvider>
    )

    const card = (await screen.findByRole("heading", {
      name: wooConnection.shopName
    })).closest("article") as HTMLElement
    fireEvent.click(within(card).getByText("Đẩy tồn kho"))

    await waitFor(() =>
      expect(triggerInventorySync).toHaveBeenCalledWith(wooConnection.id, {
        executeImmediately: false
      })
    )
    expect(
      await screen.findByText(/Đã xếp lịch đẩy tồn kho lên sàn \(JOB000042\)/)
    ).toBeInTheDocument()
  })
})
