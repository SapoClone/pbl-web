import { cleanup, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { getCurrentTenant } from "@/api/platform/tenant"
import { listBranches } from "@/api/platform/branches"
import { LabelSender } from "./OrderTable"

vi.mock("@/api/platform/tenant", () => ({ getCurrentTenant: vi.fn() }))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn() }))

const renderSender = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LabelSender branchId="b2" isDemo={false} />
    </QueryClientProvider>
  )

describe("shipping label sender", () => {
  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it("is the store and the order's branch", async () => {
    vi.mocked(getCurrentTenant).mockResolvedValue({ name: "Cửa hàng A" } as never)
    vi.mocked(listBranches).mockResolvedValue({
      data: [
        { id: "b1", name: "CN Một", address: "1 Đường Một" },
        { id: "b2", name: "CN Hai", address: "2 Đường Hai" }
      ]
    } as never)
    renderSender()
    expect(await screen.findByText("Cửa hàng A")).toBeTruthy()
    expect(await screen.findByText("CN Hai, 2 Đường Hai")).toBeTruthy()
  })

  it("shows a dash, never a made-up shop, when the data cannot be loaded", async () => {
    vi.mocked(getCurrentTenant).mockRejectedValue(new Error("down"))
    vi.mocked(listBranches).mockRejectedValue(new Error("down"))
    renderSender()
    expect(await screen.findAllByText("—")).toHaveLength(2)
    expect(document.body.textContent).not.toContain("Flagship")
  })
})
