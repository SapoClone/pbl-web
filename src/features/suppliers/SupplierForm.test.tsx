import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import * as procurement from "@/api/inventory/procurement"
import type { Warehouse } from "@/api/inventory/stock"
import type { Branch } from "@/api/platform/branches"
import type { CatalogVariant } from "@/api/catalog/variants"
import { Detail, PurchaseForm, SupplierForm } from "./SuppliersPage"

vi.mock("@/api/inventory/procurement", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/inventory/procurement")>()
  return {
    ...original,
    createSupplier: vi.fn(),
    createPurchaseOrder: vi.fn(),
    getSupplier: vi.fn(),
    updateSupplier: vi.fn()
  }
})

vi.mock("@/api/inventory/stock", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/api/inventory/stock")>(),
  listWarehouseStocks: vi.fn().mockResolvedValue({ data: [], pagination: { currentPage: 1, totalPages: 1, totalRecords: 0 } })
}))

const branches: Branch[] = [
  {
    id: "b1",
    name: "Chi nhánh 1",
    code: "CN01",
    address: null,
    phone: null,
    isWarehouse: true,
    status: "active",
    createdAt: "2026-11-01T00:00:00.000Z"
  },
  {
    id: "b2",
    name: "Chi nhánh 2",
    code: "CN02",
    address: null,
    phone: null,
    isWarehouse: true,
    status: "active",
    createdAt: "2026-11-01T00:00:00.000Z"
  }
]

const warehouses: Warehouse[] = [
  {
    id: "wh1",
    branchId: "b1",
    code: "KHO01",
    name: "Kho chi nhánh 1",
    kind: "BRANCH",
    address: null,
    isDefault: true,
    status: "ACTIVE",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z"
  },
  {
    id: "wh2",
    branchId: "b2",
    code: "KHO02",
    name: "Kho chi nhánh 2",
    kind: "BRANCH",
    address: null,
    isDefault: false,
    status: "ACTIVE",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z"
  },
  {
    id: "wh-central",
    branchId: null,
    code: "KHO-TT",
    name: "Kho trung tâm",
    kind: "CENTRAL",
    address: null,
    isDefault: false,
    status: "ACTIVE",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z"
  },
  {
    id: "wh-quarantine",
    branchId: null,
    code: "KHO-CL",
    name: "Kho cách ly",
    kind: "QUARANTINE",
    address: null,
    isDefault: false,
    status: "ACTIVE",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z"
  }
]

const variants: CatalogVariant[] = [
  {
    variantId: "sku1",
    productId: "product1",
    name: "Robusta Buôn Ma Thuột",
    label: null,
    skuCode: "ROBUSTA-01",
    barcode: null,
    price: 200000,
    status: "active"
  },
  {
    variantId: "sku2",
    productId: "product2",
    name: "Arabica Cầu Đất",
    label: "250g",
    skuCode: "ARABICA-02",
    barcode: null,
    price: 180000,
    status: "active"
  }
]

const listRow: procurement.Supplier = {
  id: "s1",
  code: "NCC01",
  name: "Cong ty A",
  phone: "0900000000",
  email: null,
  address: null,
  status: "ACTIVE",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z"
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("PurchaseForm branch selection", () => {
  it("orders each filled variant of a product and leaves the empty ones out", async () => {
    vi.mocked(procurement.createPurchaseOrder).mockResolvedValue({} as never)
    const shirt = (variantId: string, label: string, skuCode: string): CatalogVariant =>
      ({ variantId, productId: "shirt", name: "Áo thun", label, skuCode, barcode: null, price: 10, status: "active" })
    const saved = vi.fn().mockResolvedValue(undefined)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <PurchaseForm
          suppliers={[listRow]}
          branches={branches}
          warehouses={warehouses}
          variants={[shirt("v1", "Đen / M", "AT-DEN-M"), shirt("v2", "Đen / L", "AT-DEN-L"), ...variants]}
          close={vi.fn()}
          saved={saved}
        />
      </QueryClientProvider>
    )
    const supplierInput = screen.getByRole("combobox", { name: "Nhà cung cấp *" })
    fireEvent.change(supplierInput, { target: { value: "NCC01" } })
    fireEvent.click(screen.getByRole("option", { name: /NCC01/ }))

    const search = screen.getByRole("combobox", { name: "Tìm sản phẩm" })
    fireEvent.focus(search)
    fireEvent.change(search, { target: { value: "áo thun" } })
    fireEvent.click(screen.getByRole("option", { name: /Áo thun.*2 phân loại/ }))
    expect(screen.getByRole("row", { name: /Đen \/ M.*AT-DEN-M/ })).toBeTruthy()
    fireEvent.change(screen.getByRole("spinbutton", { name: "Số lượng AT-DEN-L" }), { target: { value: "5" } })
    const submit = () => fireEvent.submit(screen.getByRole("button", { name: "Tạo đơn mua" }).closest("form")!)
    submit()
    expect(await screen.findByText(/đơn giá nhập.*AT-DEN-L/i)).toBeTruthy()

    fireEvent.change(screen.getByRole("spinbutton", { name: "Đơn giá AT-DEN-L" }), { target: { value: "90000" } })
    expect(screen.queryByText(/đơn giá nhập.*AT-DEN-L/i)).toBeNull()
    submit()

    await waitFor(() => expect(saved).toHaveBeenCalled())
    expect(procurement.createPurchaseOrder).toHaveBeenCalledWith(expect.objectContaining({
      supplierId: "s1",
      warehouseId: "wh1",
      items: [{ skuId: "v2", orderedQty: "5.000", unitCost: 90000 }]
    }))
  })

  it("searches suppliers by name or code and selects the matching supplier", async () => {
    const secondSupplier = {
      ...listRow,
      id: "s2",
      code: "NCC02",
      name: "Cong ty B"
    }
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <PurchaseForm
          suppliers={[listRow, secondSupplier]}
          branches={branches}
          warehouses={warehouses}
          variants={[]}
          close={vi.fn()}
          saved={vi.fn().mockResolvedValue(undefined)}
        />
      </QueryClientProvider>
    )

    const supplierInput = screen.getByRole("combobox", {
      name: "Nhà cung cấp *"
    })
    fireEvent.focus(supplierInput)
    fireEvent.change(supplierInput, { target: { value: "NCC02" } })

    const results = screen.getByRole("listbox", {
      name: "Kết quả nhà cung cấp"
    })
    expect(results).toHaveTextContent("Cong ty B")
    expect(results).not.toHaveTextContent("Cong ty A")

    fireEvent.click(screen.getByRole("option", { name: /NCC02/ }))

    expect(supplierInput).toHaveValue("Cong ty B (NCC02)")
    expect(supplierInput).toHaveAttribute("readonly")
    expect(
      screen.queryByRole("listbox", { name: "Kết quả nhà cung cấp" })
    ).toBeNull()

    fireEvent.click(
      screen.getByRole("button", { name: "Xóa nhà cung cấp đã chọn" })
    )
    expect(supplierInput).toHaveValue("")
    expect(supplierInput).not.toHaveAttribute("readonly")
    expect(
      screen.getByRole("listbox", { name: "Kết quả nhà cung cấp" })
    ).toBeTruthy()
  })

  it("only offers warehouses belonging to the selected branch", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <PurchaseForm
          suppliers={[]}
          branches={branches}
          warehouses={warehouses}
          variants={[]}
          close={vi.fn()}
          saved={vi.fn().mockResolvedValue(undefined)}
        />
      </QueryClientProvider>
    )

    const branchSelect = screen.getByRole("combobox", { name: "Chi nhánh *" })
    const warehouseSelect = screen.getByRole("combobox", { name: "Kho nhận *" })
    await waitFor(() => expect(warehouseSelect).toHaveValue("wh1"))

    fireEvent.change(branchSelect, { target: { value: "b2" } })

    await waitFor(() => expect(warehouseSelect).toHaveValue("wh2"))
    expect(
      (warehouseSelect as HTMLSelectElement).querySelector('option[value="wh1"]')
    ).toBeNull()
    expect(
      (warehouseSelect as HTMLSelectElement).querySelector('option[value="wh2"]')
    ).not.toBeNull()
  })

  it("offers unassigned central and quarantine warehouses under the special scope", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <PurchaseForm
          suppliers={[]}
          branches={branches}
          warehouses={warehouses}
          variants={[]}
          close={vi.fn()}
          saved={vi.fn().mockResolvedValue(undefined)}
        />
      </QueryClientProvider>
    )

    const branchSelect = screen.getByRole("combobox", { name: "Chi nhánh *" })
    const warehouseSelect = screen.getByRole("combobox", { name: "Kho nhận *" })
    fireEvent.change(branchSelect, {
      target: { value: "unassigned-warehouses" }
    })

    await waitFor(() => expect(warehouseSelect).toHaveValue("wh-central"))
    expect(
      (warehouseSelect as HTMLSelectElement).querySelector('option[value="wh1"]')
    ).toBeNull()
    expect(
      (warehouseSelect as HTMLSelectElement).querySelector(
        'option[value="wh-central"]'
      )
    ).not.toBeNull()
    expect(
      (warehouseSelect as HTMLSelectElement).querySelector(
        'option[value="wh-quarantine"]'
      )
    ).not.toBeNull()
  })
})

describe("SupplierForm edit", () => {
  it("loads the full supplier and patches only the changed field", async () => {
    vi.mocked(procurement.getSupplier).mockResolvedValue({
      ...listRow,
      taxCode: "0312345678",
      note: "Ghi chu cu"
    })
    vi.mocked(procurement.updateSupplier).mockResolvedValue(listRow)
    const saved = vi.fn().mockResolvedValue(undefined)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <SupplierForm initial={listRow} close={vi.fn()} saved={saved} />
      </QueryClientProvider>
    )

    const taxInput = (await screen.findByDisplayValue("0312345678")) as HTMLInputElement
    expect(taxInput.value).toBe("0312345678")
    expect(screen.getByDisplayValue("Ghi chu cu")).toBeTruthy()

    fireEvent.change(screen.getByDisplayValue("Cong ty A"), {
      target: { value: "Cong ty B" }
    })
    fireEvent.click(screen.getByRole("button", { name: /Lưu nhà cung cấp/ }))

    await waitFor(() =>
      expect(procurement.updateSupplier).toHaveBeenCalledWith("s1", {
        name: "Cong ty B"
      })
    )
  })
})

describe("SupplierForm create", () => {
  it("creates with trimmed required fields and omits empty optional fields", async () => {
    vi.mocked(procurement.createSupplier).mockResolvedValue({
      ...listRow,
      code: "NCC-NEW",
      name: "Cong ty Moi"
    })
    const saved = vi.fn().mockResolvedValue(undefined)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <SupplierForm initial={null} close={vi.fn()} saved={saved} />
      </QueryClientProvider>
    )

    fireEvent.change(screen.getByRole("textbox", { name: "Mã NCC *" }), {
      target: { value: "NCC-NEW" }
    })
    fireEvent.change(screen.getByRole("textbox", { name: "Tên NCC *" }), {
      target: { value: "  Cong ty Moi  " }
    })
    fireEvent.click(screen.getByRole("button", { name: /Lưu nhà cung cấp/ }))

    await waitFor(() =>
      expect(procurement.createSupplier).toHaveBeenCalledWith({
        code: "NCC-NEW",
        name: "Cong ty Moi",
        phone: undefined,
        email: undefined,
        address: undefined,
        taxCode: undefined,
        note: undefined
      })
    )
  })

  it("rejects invalid email before creating the supplier", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <SupplierForm initial={null} close={vi.fn()} saved={vi.fn()} />
      </QueryClientProvider>
    )

    fireEvent.change(screen.getByRole("textbox", { name: "Mã NCC *" }), {
      target: { value: "NCC-NEW" }
    })
    fireEvent.change(screen.getByRole("textbox", { name: "Tên NCC *" }), {
      target: { value: "Cong ty Moi" }
    })
    fireEvent.change(screen.getByRole("textbox", { name: "Email" }), {
      target: { value: "email-khong-hop-le" }
    })
    const saveButton = screen.getByRole("button", { name: /Lưu nhà cung cấp/ })
    fireEvent.submit(saveButton.closest("form")!)

    expect(await screen.findByText("Email nhà cung cấp chưa đúng định dạng.")).toBeTruthy()
    expect(procurement.createSupplier).not.toHaveBeenCalled()
  })
})

describe("PurchaseOrder detail", () => {
  it("names each line with product, variant and SKU", () => {
    render(
      <Detail
        po={{ id: "po1", code: "PO-1", supplierId: "s1", warehouseId: "wh1", status: "APPROVED", totalAmount: 0, createdAt: "2026-11-01T00:00:00.000Z", expectedDate: null, note: null, items: [{ id: "l1", skuId: "sku2", orderedQty: "1", receivedQty: "0", remainingQty: "1", unitCost: 1 }] } as never}
        variants={variants}
        close={vi.fn()}
      />
    )
    expect(screen.getByRole("cell", { name: "Arabica Cầu Đất - 250g (ARABICA-02)" })).toBeTruthy()
  })
})
