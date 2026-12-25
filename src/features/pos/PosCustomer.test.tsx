import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as variantsApi from "@/api/catalog/variants"
import * as customersApi from "@/api/customer/customers"
import * as stockApi from "@/api/inventory/stock"
import * as branchesApi from "@/api/platform/branches"
import * as ordersApi from "@/api/sales/orders"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { PosPage } from "./PosPage"

vi.mock("@/api/catalog/variants", () => ({ listActiveVariants: vi.fn() }))
vi.mock("@/api/customer/customers", () => ({ listCustomers: vi.fn(), createCustomer: vi.fn() }))
vi.mock("@/api/inventory/stock", () => ({ listStock: vi.fn() }))
vi.mock("@/api/platform/branches", () => ({ listBranches: vi.fn() }))
vi.mock("@/api/sales/orders", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/sales/orders")>()
  return {
    ...original,
    getActivePosShift: vi.fn(),
    listAvailablePosShifts: vi.fn(),
    posCheckout: vi.fn(),
    quotePos: vi.fn(async () => ({ lines: [] }))
  }
})

const an = { id: "c-an", code: "KH1", name: "Nguyễn Văn An", phone: "0912345678", source: "LAZADA", status: "ACTIVE", createdAt: "" }
const binh = { id: "c-binh", code: "KH2", name: "Trần Thị Bình", phone: "0987654321", source: "POS", status: "ACTIVE", createdAt: "" }

const tokenWith = (perms: string[]) => `h.${btoa(JSON.stringify({ perms }))}.s`

function signIn(accessToken = "t") {
  useStoreAuth.setState({
    tokens: { userId: "u1", accessToken, refreshToken: "r", tokenExpires: Date.now() + 3600_000, tenantId: "t1", tenants: [] }
  })
}

function renderPos() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <PosPage />
    </QueryClientProvider>
  )
}

const field = () => screen.getByRole("combobox", { name: /Khách hàng/ }) as HTMLInputElement
const type = (value: string) => fireEvent.change(field(), { target: { value } })
const press = (key: string) => fireEvent.keyDown(field(), { key })
const pay = () => fireEvent.click(screen.getByRole("button", { name: /Thanh toán và tạo đơn/ }))
const sale = () => vi.mocked(ordersApi.posCheckout).mock.calls[0][0]

async function readyCart() {
  renderPos()
  await screen.findByText(/Q01.*Đang mở/)
  fireEvent.click(await screen.findByText("Ao thun - M"))
}

describe("POS customer picker", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/")
    signIn()
    vi.mocked(branchesApi.listBranches).mockResolvedValue({ data: [{ id: "b1", name: "Chi nhánh chính", code: "CN01" }] } as never)
    vi.mocked(variantsApi.listActiveVariants).mockResolvedValue([
      { variantId: "v-m", productId: "p1", name: "Ao thun", label: "M", skuCode: "AO-M", barcode: null, price: 130000, imageUrl: null, status: "active", category: null, avgCostPrice: 70000 }
    ] as never)
    vi.mocked(stockApi.listStock).mockResolvedValue({ data: [{ sku: "AO-M", name: "Ao thun (M)", available: 20 }] } as never)
    vi.mocked(customersApi.listCustomers).mockImplementation(async (params) => {
      const items = [an, binh].filter((c) => !params?.q || `${c.name} ${c.phone}`.includes(params.q))
      return { items, total: items.length, page: 1, limit: 20 }
    })
    vi.mocked(customersApi.createCustomer).mockReset()
    vi.mocked(ordersApi.getActivePosShift).mockResolvedValue({
      id: "sh1", branchId: "b1", registerCode: "Q01", status: "OPEN", version: 1, openingCash: 0, expectedCash: 0, openedAt: "2026-11-22T01:00:00.000Z"
    })
    vi.mocked(ordersApi.listAvailablePosShifts).mockResolvedValue([])
    vi.mocked(ordersApi.posCheckout).mockReset().mockResolvedValue({
      checkoutId: "c1", orderId: "o1", orderCode: "HD-1", state: "CONFIRMED", paymentStatus: "PAID", fulfillmentStatus: "FULFILLED", shiftId: "sh1"
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("searches on the server and picks with the keyboard, without paying on Enter", async () => {
    await readyCart()
    fireEvent.click(field())
    await screen.findByRole("option", { name: /Nguyễn Văn An/ })
    type("Bình")
    await screen.findByRole("option", { name: /Trần Thị Bình/ })
    expect(customersApi.listCustomers).toHaveBeenCalledWith(expect.objectContaining({ q: "Bình" }))
    expect(field()).toHaveAttribute("aria-expanded", "true")
    expect(fireEvent.keyDown(field(), { key: "Enter" })).toBe(false) // the form is not submitted
    expect(field().value).toBe("Trần Thị Bình")
    expect(screen.queryByRole("listbox")).toBeNull()
    expect(ordersApi.posCheckout).not.toHaveBeenCalled()
    pay()
    await waitFor(() => expect(ordersApi.posCheckout).toHaveBeenCalledTimes(1))
    expect(sale()).toMatchObject({ customerId: "c-binh", customerName: "Trần Thị Bình" })
  })

  it("moves with the arrows and closes with Escape and on leaving the field", async () => {
    await readyCart()
    fireEvent.click(field())
    await screen.findByRole("option", { name: /Nguyễn Văn An/ })
    press("ArrowDown")
    press("ArrowDown")
    expect(screen.getByRole("option", { name: /Trần Thị Bình/ })).toHaveAttribute("aria-selected", "true")
    press("ArrowUp")
    expect(field().getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { name: /Nguyễn Văn An/ }).id)
    press("Escape")
    expect(screen.queryByRole("listbox")).toBeNull()
    press("ArrowDown")
    expect(screen.getByRole("listbox")).toBeInTheDocument()
    fireEvent.blur(field())
    expect(screen.queryByRole("listbox")).toBeNull()
  })

  it("clears back to a walk-in customer", async () => {
    await readyCart()
    fireEvent.click(field())
    fireEvent.click(await screen.findByRole("option", { name: /Nguyễn Văn An/ }))
    fireEvent.click(screen.getByRole("button", { name: "Bỏ chọn khách hàng" }))
    expect(field().value).toBe("")
    pay()
    await waitFor(() => expect(ordersApi.posCheckout).toHaveBeenCalledTimes(1))
    expect(sale().customerId).toBeUndefined()
    expect(sale().customerName).toBeUndefined()
  })

  it("keeps a customer per order tab", async () => {
    await readyCart()
    fireEvent.click(field())
    fireEvent.click(await screen.findByRole("option", { name: /Nguyễn Văn An/ }))
    fireEvent.click(screen.getByRole("button", { name: /Lưu tạm/ }))
    expect(field().value).toBe("")
    fireEvent.click(screen.getByRole("button", { name: /^Đơn #1/ }))
    expect(field().value).toBe("Nguyễn Văn An")
  })

  it("creates a customer from the typed digits and selects them", async () => {
    vi.mocked(customersApi.createCustomer).mockResolvedValue({ ...an, id: "c-new", name: "Lê Mới", phone: "0909000111" } as never)
    await readyCart()
    type("0909000111")
    await screen.findByText("Không tìm thấy khách hàng.")
    press("Enter")
    const dialog = await screen.findByRole("dialog")
    const phone = within(dialog).getByLabelText(/Số điện thoại/) as HTMLInputElement
    const name = within(dialog).getByLabelText(/Tên khách hàng/) as HTMLInputElement
    expect(phone.value).toBe("0909000111")
    expect(name.value).toBe("")
    expect(document.activeElement).toBe(name)
    fireEvent.change(name, { target: { value: " Lê Mới " } })
    fireEvent.submit(name.closest("form")!)
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(customersApi.createCustomer).toHaveBeenCalledWith({ name: "Lê Mới", phone: "0909000111", source: "POS" })
    expect(field().value).toBe("Lê Mới")
    expect(ordersApi.posCheckout).not.toHaveBeenCalled()
    pay()
    await waitFor(() => expect(ordersApi.posCheckout).toHaveBeenCalledTimes(1))
    expect(sale()).toMatchObject({ customerId: "c-new", customerName: "Lê Mới" })
  })

  it("explains a phone that is already taken, keeps the values and selects nobody", async () => {
    vi.mocked(customersApi.createCustomer).mockRejectedValue(
      Object.assign(new Error("409"), { isAxiosError: true, response: { status: 409, data: { message: "Customer with normalized phone already exists" } } })
    )
    await readyCart()
    type("Khách Trùng")
    fireEvent.click(await screen.findByRole("option", { name: /Thêm khách mới/ }))
    const dialog = await screen.findByRole("dialog")
    const name = within(dialog).getByLabelText(/Tên khách hàng/) as HTMLInputElement
    expect(name.value).toBe("Khách Trùng")
    fireEvent.change(within(dialog).getByLabelText(/Số điện thoại/), { target: { value: "0912345678" } })
    fireEvent.submit(name.closest("form")!)
    expect((await within(dialog).findByRole("alert")).textContent).toBe("Số điện thoại này đã có khách dùng. Đóng cửa sổ và gõ số này vào ô khách hàng để chọn.")
    expect(name.value).toBe("Khách Trùng")
    fireEvent.keyDown(name, { key: "Escape" })
    expect(screen.queryByRole("dialog")).toBeNull()
    pay()
    await waitFor(() => expect(ordersApi.posCheckout).toHaveBeenCalledTimes(1))
    expect(sale().customerId).toBeUndefined()
  })

  it("does not offer to create without customers.create", async () => {
    signIn(tokenWith(["orders.create", "customers.view"]))
    await readyCart()
    fireEvent.click(field())
    await screen.findByRole("option", { name: /Nguyễn Văn An/ })
    expect(screen.queryByRole("option", { name: /Thêm khách mới/ })).toBeNull()
  })

  it("says so when the customer search fails", async () => {
    vi.mocked(customersApi.listCustomers).mockRejectedValue(new Error("boom"))
    await readyCart()
    fireEvent.click(field())
    expect(await screen.findByText("Không tải được danh sách khách hàng.")).toBeInTheDocument()
    expect(screen.queryByText("Không tìm thấy khách hàng.")).toBeNull()
  })
})
