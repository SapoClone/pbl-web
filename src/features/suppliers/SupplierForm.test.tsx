import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import * as procurement from "@/api/inventory/procurement"
import type { Warehouse } from "@/api/inventory/stock"
import type { Branch } from "@/api/platform/branches"
import { PurchaseForm, SupplierForm } from "./SuppliersPage"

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
