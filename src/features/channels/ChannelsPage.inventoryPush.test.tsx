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
import { DEMO_CONNECTIONS, DEMO_SYNC_JOBS } from "./channels.demo"

const wooConnection = DEMO_CONNECTIONS.find(
  (c) => c.provider === "WOOCOMMERCE"
)!

const finishedJob = { ...DEMO_SYNC_JOBS[0], connectionId: wooConnection.id }

const { triggerInventorySync, triggerProductSync, retrySyncJob } = vi.hoisted(
  () => ({
    triggerInventorySync: vi.fn(),
    triggerProductSync: vi.fn(),
    retrySyncJob: vi.fn()
  })
)

vi.mock("@/api/integration", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/integration")>()),
  getIntegrationHealth: vi.fn(async () => ({ status: "ok" })),
  listChannelConnections: vi.fn(async () => [wooConnection]),
  listSkuMappings: vi.fn(async () => []),
  listSyncJobs: vi.fn(async () => [finishedJob]),
  listSyncConflicts: vi.fn(async () => []),
  listReconciliationRuns: vi.fn(async () => []),
  triggerInventorySync,
  triggerProductSync,
  retrySyncJob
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

describe("Channels page: jobs that wait for the shop", () => {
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

    const card = (
      await screen.findByRole("heading", {
        name: wooConnection.shopName
      })
    ).closest("article") as HTMLElement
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

  const openJobs = async () => {
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ChannelsPage />
      </QueryClientProvider>
    )
    await screen.findByRole("heading", { name: wooConnection.shopName })
    fireEvent.click(screen.getByRole("button", { name: /Tác vụ đồng bộ/ }))
  }

  it("queues the product download", async () => {
    triggerProductSync.mockResolvedValue({
      job: { id: "j2", code: "JOB000043", status: "PENDING" },
      deduplicated: false
    })
    await openJobs()
    fireEvent.click(await screen.findByText("Tải & Khớp danh mục SP"))

    await waitFor(() =>
      expect(triggerProductSync).toHaveBeenCalledWith(wooConnection.id, {
        executeImmediately: false
      })
    )
    expect(
      await screen.findByText(/Đã xếp lịch tải sản phẩm từ sàn \(JOB000043\)/)
    ).toBeInTheDocument()
  })

  it("queues a job that is run again", async () => {
    retrySyncJob.mockResolvedValue({ ...finishedJob, status: "PENDING" })
    await openJobs()
    fireEvent.click(await screen.findByText("Chạy lại"))

    await waitFor(() =>
      expect(retrySyncJob).toHaveBeenCalledWith(finishedJob.id, {
        executeImmediately: false
      })
    )
    expect(
      await screen.findByText(
        new RegExp(`Đã xếp lịch chạy lại ${finishedJob.code}`)
      )
    ).toBeInTheDocument()
  })
})
