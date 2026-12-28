import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { AxiosError } from "axios"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getAiRun, startAiRun, type AiAnswer } from "@/api/insight/ai"
import { listBranches } from "@/api/platform/branches"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { AssistantPage } from "./AssistantPage"
import { BranchAiAnalysis } from "./BranchAiAnalysis"

vi.mock("@/api/insight/ai", () => ({ startAiRun: vi.fn(), getAiRun: vi.fn() }))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn() }))

const answer: AiAnswer = {
  title: "Doanh thu tuần",
  summary: "Quận 1 dẫn đầu.",
  findings: ["Quận 1 chiếm 75%."],
  suggestions: ["Kiểm tra Hà Nội."],
  blocks: [
    {
      type: "table",
      title: "Doanh thu theo chi nhánh",
      columns: [
        { key: "branch", label: "Chi nhánh", format: "text" },
        { key: "netSalesRevenue", label: "Doanh thu thuần", format: "money" },
        { key: "grossMarginPct", label: "Biên lãi gộp", format: "percent" }
      ],
      rows: [
        { branch: "Quận 1", netSalesRevenue: 750000, grossMarginPct: 20.5 },
        { branch: "Hà Nội", netSalesRevenue: 0, grossMarginPct: null }
      ]
    }
  ],
  sources: [{ report: "So sánh chi nhánh", from: "2026-12-22", to: "2026-12-28", branch: null }]
}
const run = (status: "running" | "done" | "failed") => ({
  id: "r1", conversationId: "c1", question: "q", status, result: status === "done" ? answer : null
})
const httpError = (status: number, message: string) =>
  new AxiosError("x", undefined, undefined, undefined, { status, data: { message } } as never)

const show = (ui: JSX.Element) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  )
const ask = (text: string) => {
  fireEvent.change(screen.getByLabelText("Câu hỏi"), { target: { value: text } })
  fireEvent.click(screen.getByRole("button", { name: "Gửi" }))
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
  useStoreAuth.setState({
    tokens: { userId: "u1", accessToken: "t", refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
  })
  vi.mocked(listBranches).mockResolvedValue({ data: [{ id: "b1", name: "Quận 1", status: "active", code: "Q1" }] } as never)
  vi.mocked(startAiRun).mockResolvedValue({ id: "r1", conversationId: "c1", status: "running" })
  vi.mocked(getAiRun).mockResolvedValue(run("done"))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe("AssistantPage", () => {
  it("waits for the answer, then shows it with its numbers and source", async () => {
    vi.mocked(getAiRun).mockResolvedValueOnce(run("running"))
    show(<AssistantPage />)
    ask("Chi nhánh nào tốt?")
    expect(await screen.findByText("Chi nhánh nào tốt?")).toBeTruthy()
    expect(await screen.findByRole("status")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Gửi" }) as HTMLButtonElement).disabled).toBe(true)

    expect(await screen.findByText("Quận 1 dẫn đầu.", undefined, { timeout: 4000 })).toBeTruthy()
    const rows = within(screen.getByRole("table", { name: "Doanh thu theo chi nhánh" })).getAllByRole("row")
    expect(rows[1].textContent).toBe("Quận 1750.000đ20,5%")
    expect(rows[2].textContent).toBe("Hà Nội0đ—")
    expect(screen.getByText(/Nguồn:.*So sánh chi nhánh.*22\/12\/2026.*28\/12\/2026/)).toBeTruthy()
  })

  it("keeps the conversation for the next question and drops it for a new one", async () => {
    show(<AssistantPage />)
    ask("Câu 1")
    await screen.findByText("Quận 1 dẫn đầu.")
    ask("Câu 2")
    await waitFor(() => expect(startAiRun).toHaveBeenCalledTimes(2))
    expect(vi.mocked(startAiRun).mock.calls.map(([input]) => input)).toEqual([
      { kind: "chat", question: "Câu 1", conversationId: undefined, branches: [{ id: "b1", name: "Quận 1" }] },
      { kind: "chat", question: "Câu 2", conversationId: "c1", branches: [{ id: "b1", name: "Quận 1" }] }
    ])
    await waitFor(() => expect((screen.getByRole("button", { name: "Cuộc trò chuyện mới" }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole("button", { name: "Cuộc trò chuyện mới" }))
    expect(screen.queryByText("Câu 1")).toBeNull()
  })

  it("asks a suggested question with one click", async () => {
    show(<AssistantPage />)
    fireEvent.click(screen.getByRole("button", { name: "Sản phẩm nào sắp hết hàng?" }))
    await waitFor(() =>
      expect(startAiRun).toHaveBeenCalledWith(expect.objectContaining({ question: "Sản phẩm nào sắp hết hàng?" }))
    )
  })

  it.each([
    [503, "Trợ lý AI chưa được bật."],
    [429, "Cửa hàng đã dùng hết 50 lượt hỏi AI hôm nay."]
  ])("shows why the question was refused (%i) and keeps it to resend", async (status, message) => {
    vi.mocked(startAiRun).mockRejectedValue(httpError(status, message))
    show(<AssistantPage />)
    ask("Câu 1")
    expect((await screen.findByRole("alert")).textContent).toContain(message)
    expect((screen.getByLabelText("Câu hỏi") as HTMLTextAreaElement).value).toBe("Câu 1")
  })

  it("says so when the AI could not answer", async () => {
    vi.mocked(getAiRun).mockResolvedValue(run("failed"))
    show(<AssistantPage />)
    ask("Câu 1")
    expect((await screen.findByRole("alert")).textContent).toMatch(/không trả lời được/)
  })

  it("does not send an empty question", () => {
    show(<AssistantPage />)
    ask("   ")
    expect(startAiRun).not.toHaveBeenCalled()
  })
})

describe("BranchAiAnalysis", () => {
  it("analyses the shown period on request only", async () => {
    show(<BranchAiAnalysis from="2026-12-22" to="2026-12-28" branches={[{ id: "b1", name: "Quận 1" }]} />)
    expect(startAiRun).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Phân tích bằng AI" }))
    expect(await screen.findByText("Quận 1 dẫn đầu.")).toBeTruthy()
    expect(startAiRun).toHaveBeenCalledWith({
      kind: "branch", from: "2026-12-22", to: "2026-12-28", branches: [{ id: "b1", name: "Quận 1" }]
    })
  })
})
