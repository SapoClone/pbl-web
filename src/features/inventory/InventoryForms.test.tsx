import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { CatalogVariant } from "@/api/catalog/variants"
import { listWarehouseStocks, type Warehouse } from "@/api/inventory/stock"
import { InventoryForm } from "./InventoryForms"

vi.mock("@/api/inventory/stock", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/api/inventory/stock")>(),
  listWarehouseStocks: vi.fn()
}))

const warehouse = { id: "wh1", code: "KHO1", name: "Kho 1", isDefault: true, status: "ACTIVE" } as Warehouse
const variant = (variantId: string, productId: string, name: string, label: string | null, skuCode: string, barcode: string | null = null): CatalogVariant =>
  ({ variantId, productId, name, label, skuCode, barcode, price: 10, status: "active" })
const variants = [
  variant("v1", "p1", "Áo thun", "Đen / M", "AT-DEN-M", "8930001"),
  variant("v2", "p1", "Áo thun", "Đen / L", "AT-DEN-L"),
  variant("v3", "p2", "Quần kaki", "S", "QS-S")
]

const open = (onSubmit = vi.fn().mockResolvedValue(undefined), rows = variants, variantsStatus?: "pending" | "error") => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><InventoryForm mode="receipt" warehouses={[warehouse]} variants={rows} variantsStatus={variantsStatus} branches={[]} isPending={false} onClose={vi.fn()} onSubmit={onSubmit} /></QueryClientProvider>)
  return onSubmit
}
const search = () => screen.getByRole("combobox", { name: "Tìm sản phẩm" })
const find = (text: string) => { fireEvent.focus(search()); fireEvent.change(search(), { target: { value: text } }) }
const type = (name: string, value: string) => fireEvent.change(screen.getByRole("spinbutton", { name }), { target: { value } })
const results = () => within(screen.getByRole("listbox")).getAllByRole("option")
const send = () => fireEvent.submit(screen.getByRole("dialog").querySelector("form")!)

beforeEach(() => {
  vi.mocked(listWarehouseStocks).mockImplementation(async (_warehouseId, options) =>
    ({ data: options?.skuId === "v1" ? [{ onHandQty: "12.000" }] : [], pagination: { currentPage: 1, totalPages: 1, totalRecords: 0 } }) as never)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe("Phiếu nhập kho theo sản phẩm", () => {
  it("shows every variant of the chosen product with its stock and sends only the filled ones", async () => {
    const onSubmit = open()
    find("áo")
    expect(results()).toHaveLength(1)
    fireEvent.click(screen.getByRole("option", { name: /Áo thun.*2 phân loại/ }))

    const card = screen.getByRole("group", { name: "Áo thun" })
    const first = within(card).getByRole("row", { name: /Đen \/ M.*AT-DEN-M/ })
    const second = within(card).getByRole("row", { name: /Đen \/ L.*AT-DEN-L/ })
    await waitFor(() => expect(within(first).getByRole("cell", { name: "12" })).toBeTruthy())
    await waitFor(() => expect(within(second).getByRole("cell", { name: "0" })).toBeTruthy())
    expect(listWarehouseStocks).toHaveBeenCalledWith("wh1", { skuId: "v1" })

    type("Số lượng AT-DEN-L", "3")
    type("Giá vốn AT-DEN-L", "9000")
    send()

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0].items).toEqual([{ skuId: "v2", qty: "3.000", unitCost: 9000 }])
  })

  it.each(["AT-DEN-L", "8930001"])("finds the exact variant by %s and focuses its quantity", (code) => {
    open()
    find(code)
    expect(results()).toHaveLength(1)
    fireEvent.keyDown(search(), { key: "Enter" })
    expect(document.activeElement?.getAttribute("aria-label")).toBe(`Số lượng ${code === "8930001" ? "AT-DEN-M" : code}`)
  })

  it("does not send when nothing is filled or a cost has no quantity", async () => {
    const onSubmit = open()
    find("quần")
    fireEvent.click(screen.getByRole("option", { name: /Quần kaki/ }))
    send()
    expect(await screen.findByText(/ít nhất một phân loại/)).toBeTruthy()
    type("Giá vốn QS-S", "100")
    send()
    expect(await screen.findByText(/QS-S.*chưa nhập số lượng/)).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("asks for a cost, and takes 0 only when it is typed", async () => {
    const onSubmit = open()
    find("quần")
    fireEvent.click(screen.getByRole("option", { name: /Quần kaki/ }))
    type("Số lượng QS-S", "2")
    send()
    expect(await screen.findByText(/QS-S: chưa nhập giá vốn/)).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()

    type("Giá vốn QS-S", "0")
    expect(screen.queryByText(/chưa nhập giá vốn/)).toBeNull()
    send()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0].items).toEqual([expect.objectContaining({ qty: "2.000", unitCost: 0 })])
  })

  it("says the stock could not be loaded instead of showing 0", async () => {
    vi.mocked(listWarehouseStocks).mockRejectedValue(new Error("down"))
    open()
    find("quần")
    fireEvent.click(screen.getByRole("option", { name: /Quần kaki/ }))
    const row = screen.getByRole("row", { name: /QS-S/ })
    await waitFor(() => expect(within(row).getByRole("cell", { name: "Lỗi tải" })).toBeTruthy())
    expect(within(row).queryByRole("cell", { name: "0" })).toBeNull()
  })

  it("says the product list could not be loaded instead of saying there is no product", () => {
    open(undefined, [], "error")
    find("áo")
    expect(screen.getByText(/Không tải được danh sách sản phẩm/)).toBeTruthy()
  })
})
