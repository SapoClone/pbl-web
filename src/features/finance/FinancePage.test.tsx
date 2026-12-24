import { fireEvent, render, screen, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

const get = vi.fn()
vi.mock("@/api/axios", () => ({ gatewayClient: { get: (...a: unknown[]) => get(...a), post: vi.fn(), patch: vi.fn() } }))

import { FinancePage } from "./FinancePage"

const answers: Record<string, unknown> = {
  "/cashbook/entries": {
    data: [
      { id: "e1", code: "PT000003", direction: "RECEIPT", voucherType: "SALES_SETTLEMENT", amount: 470000, status: "POSTED", createdAt: "2026-12-24T21:10:28.261Z" },
      { id: "e2", code: "PC000002", direction: "EXPENSE", voucherType: "EXPENSE", amount: "120000", status: "DRAFT", createdAt: "2026-12-19T03:00:00.000Z" }
    ],
    pagination: { limit: 50, offset: 0, total: 2 }
  },
  "/cashbook/categories": { data: [{ id: "c1", code: "THU_BAN_HANG", name: "Thu bán hàng", direction: "RECEIPT", status: "ACTIVE" }] },
  "/cash-accounts": { data: [{ id: "a1", code: "KETSAT-Q1", name: "Két sắt Quận 1", currentBalance: 45000000, status: "ACTIVE" }] },
  "/refunds": { data: [], pagination: { limit: 50, offset: 0, total: 0 } }
}

beforeEach(() => {
  get.mockReset()
  get.mockImplementation((url: string) => Promise.resolve({ data: answers[url.replace("/finance/api/v1/finance", "")] ?? { data: [] } }))
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FinancePage />
    </QueryClientProvider>
  )
})

const section = async (title: string) => (await screen.findByRole("heading", { name: title })).closest("section") as HTMLElement

describe("finance page", () => {
  it("shows each voucher with its amount, day and state in Vietnamese", async () => {
    const vouchers = await section("Phiếu thu, chi")
    expect(within(vouchers).getByText("PT000003")).toBeTruthy()
    expect(within(vouchers).getByText("+470.000 ₫")).toBeTruthy()
    expect(within(vouchers).getByText("-120.000 ₫")).toBeTruthy()
    expect(within(vouchers).getByText("Đã ghi sổ")).toBeTruthy()
    expect(within(vouchers).getByText(/Phiếu thu · 25\/12\/2026/)).toBeTruthy()
    expect(within(await section("Quỹ tiền")).getByText("45.000.000 ₫")).toBeTruthy()
    expect(within(await section("Danh mục thu, chi")).getByText(/^Thu bán hàng/)).toBeTruthy()
  })

  it("shows one list per tab, not the paging numbers", async () => {
    fireEvent.click(screen.getByRole("button", { name: "Hoàn tiền" }))
    expect(within(await section("Hoàn tiền")).getByText("Chưa có dữ liệu.")).toBeTruthy()
    expect(screen.queryByRole("heading", { name: "pagination" })).toBeNull()
  })
})
