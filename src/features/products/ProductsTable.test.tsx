import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { Product } from "@/shared/dashboard/dashboard.types"
import { ProductsTable } from "./ProductsTable"

const product = (name: string, over: Partial<Product> = {}): Product => ({
  id: name,
  name,
  sku: `SKU-${name}`,
  category: "Khác",
  stock: 0,
  price: "—",
  state: "Đang bán",
  variantCount: 1,
  stockInfo: { available: 50, level: "ok", outCount: 0, variantCount: 1 },
  ...over
})

const out = product("Cà phê", { stockInfo: { available: 0, level: "out", outCount: 1, variantCount: 1 } })
const low = product("Trà đào", { stockInfo: { available: 4, level: "low", outCount: 0, variantCount: 1 } })
const partial = product("Áo thun", {
  variantCount: 3,
  priceRange: [159000, 189000],
  stockInfo: { available: 42, level: "low", outCount: 1, variantCount: 3 }
})
const ok = product("Ly sứ")

const rowOf = (name: string) => screen.getByText(name).closest("tr")!
const names = () => screen.getAllByTestId("product-name").map((node) => node.textContent)
const filter = (name: RegExp) => within(screen.getByRole("group", { name: "Lọc theo tồn kho" })).getByRole("button", { name })

describe("ProductsTable stock view", () => {
  it("says in words which products are out, low or partly out, with the sellable quantity", () => {
    render(<ProductsTable products={[ok, partial, low, out]} />)
    expect(within(rowOf("Cà phê")).getByText("Hết hàng")).toBeTruthy()
    expect(within(rowOf("Trà đào")).getByText("Sắp hết")).toBeTruthy()
    expect(within(rowOf("Áo thun")).getByText("Hết 1/3 biến thể")).toBeTruthy()
    expect(within(rowOf("Ly sứ")).getByText("Còn hàng")).toBeTruthy()
    expect(within(rowOf("Áo thun")).getByText("42")).toBeTruthy()
    expect(within(rowOf("Áo thun")).getByText("159.000 – 189.000 ₫")).toBeTruthy()
  })

  it("puts the products that need attention first, those still on sale before the rest", () => {
    const stopped = product("Đã ngừng", { state: "Ngừng kinh doanh", stockInfo: out.stockInfo })
    render(<ProductsTable products={[ok, stopped, partial, low, out]} />)
    expect(names()).toEqual(["Cà phê", "Trà đào", "Áo thun", "Ly sứ", "Đã ngừng"])
  })

  it("filters by stock with one click and shows the counts", () => {
    render(<ProductsTable products={[ok, partial, low, out]} />)
    expect(filter(/Hết hàng/).textContent).toContain("1")
    expect(filter(/Cần nhập thêm/).textContent).toContain("2")
    fireEvent.click(filter(/Hết hàng/))
    expect(names()).toEqual(["Cà phê"])
    expect(filter(/Hết hàng/).getAttribute("aria-pressed")).toBe("true")
  })

  it("keeps variants closed until the row is opened", () => {
    const renderVariants = vi.fn((item: Product) => <p>Biến thể của {item.name}</p>)
    render(<ProductsTable products={[partial]} renderVariants={renderVariants} />)
    expect(screen.queryByText("Biến thể của Áo thun")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Xem biến thể của Áo thun" }))
    expect(screen.getByText("Biến thể của Áo thun")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Ẩn biến thể của Áo thun" }))
    expect(screen.queryByText("Biến thể của Áo thun")).toBeNull()
  })

  it("shows an unknown stock as unknown, never as zero or out of stock", () => {
    const retry = vi.fn()
    render(<ProductsTable products={[product("Ly sứ", { stockInfo: null })]} stockFailed onRetryStock={retry} />)
    expect(screen.getByRole("alert").textContent).toContain("Không tải được tồn kho")
    expect(within(rowOf("Ly sứ")).queryByText("Hết hàng")).toBeNull()
    expect(within(rowOf("Ly sứ")).getByText("Chưa rõ")).toBeTruthy()
    expect(within(rowOf("Ly sứ")).queryByText("0")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))
    expect(retry).toHaveBeenCalled()
  })

  it("does not call a combo out of stock: its stock comes from its components", () => {
    render(<ProductsTable products={[product("Combo quà", { isCombo: true, stockInfo: null })]} />)
    expect(within(rowOf("Combo quà")).getByText("Theo thành phần")).toBeTruthy()
  })

  it("filters by WooCommerce", () => {
    render(<ProductsTable products={[ok, product("Bán Woo", { wooSkuCount: 1 })]} />)
    fireEvent.change(screen.getByLabelText("Lọc theo kênh bán"), { target: { value: "WOOCOMMERCE" } })
    expect(names()).toEqual(["Bán Woo"])
  })

  it("shows 20 products a page and goes back to page 1 when a filter changes", () => {
    const many = Array.from({ length: 25 }, (_, i) => product(`SP ${String(i + 1).padStart(2, "0")}`))
    render(<ProductsTable products={many} />)
    expect(names()).toHaveLength(20)
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }))
    expect(names()).toEqual(["SP 21", "SP 22", "SP 23", "SP 24", "SP 25"])
    fireEvent.change(screen.getByPlaceholderText("Tìm tên sản phẩm, mã SKU..."), { target: { value: "SP 01" } })
    expect(names()).toEqual(["SP 01"])
  })
})
