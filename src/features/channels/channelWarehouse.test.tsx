import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { validateWooCommerceForm, type ChannelConnection } from "@/api/integration"
import type { InventoryWarehouse } from "@/api/inventory/warehouses"
import type { Branch } from "@/api/platform/branches"
import { ConnectionSyncConfigModal } from "./ChannelAdvancedModals"
import { LazadaConnectionModal } from "./ChannelModals"
import { WooCommerceConnectModal } from "./WooCommerceConnectModal"

const branches = [{ id: "b1", name: "CN1", code: "CN1" }] as Branch[]
const warehouses = [
  { id: "w1", name: "Kho phụ", code: "K1", branchId: "b1", isDefault: false },
  { id: "w2", name: "Kho chính", code: "K2", branchId: "b1", isDefault: true }
] as InventoryWarehouse[]

const noop = () => undefined
const allWarehouses = /Tổng hợp tất cả kho/

describe("a channel connection needs a warehouse", () => {
  it("WooCommerce form rejects a missing warehouse", () => {
    const errors = validateWooCommerceForm({
      siteUrl: "https://shop.example.com",
      consumerKey: "ck_a",
      consumerSecret: "cs_a",
      shopName: "",
      branchId: "b1",
      warehouseId: ""
    })
    expect(Object.keys(errors)).toEqual(["warehouseId"])
  })

  it("WooCommerce modal preselects the branch default warehouse", () => {
    render(
      <WooCommerceConnectModal
        branches={branches}
        warehouses={warehouses}
        onClose={noop}
        onConnected={noop}
      />
    )
    expect(screen.getByRole("combobox", { name: /Kho xuất hàng/ })).toHaveValue("w2")
  })

  it("Lazada form does not submit without a warehouse", async () => {
    const onSubmit = vi.fn()
    render(
      <LazadaConnectionModal
        branches={branches}
        warehouses={[]}
        pending={false}
        onClose={noop}
        onSubmit={onSubmit}
      />
    )
    expect(screen.queryByRole("option", { name: allWarehouses })).toBeNull()
    fireEvent.submit(document.querySelector("form")!)
    await waitFor(() => expect(screen.getByText(/Vui lòng chọn kho/)).toBeInTheDocument())
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("edit form offers no all-warehouses choice and requires one", () => {
    render(
      <ConnectionSyncConfigModal
        connection={{ id: "c1", shopName: "S", branchId: "b1", warehouseId: null } as ChannelConnection}
        warehouses={warehouses}
        pending={false}
        onClose={noop}
        onSave={vi.fn()}
      />
    )
    expect(screen.queryByRole("option", { name: allWarehouses })).toBeNull()
    expect(screen.getByRole("combobox", { name: /Kho nguồn/ })).toBeRequired()
  })
})

const twoBranches = [
  { id: "b1", name: "CN1", code: "CN1" },
  { id: "b2", name: "CN2", code: "CN2" },
  { id: "b3", name: "CN3", code: "CN3" }
] as Branch[]
const mixed = [
  ...warehouses,
  { id: "w3", name: "Kho CN2", code: "K3", branchId: "b2", status: "ACTIVE", isDefault: true },
  { id: "w4", name: "Kho ngừng", code: "K4", branchId: "b1", status: "INACTIVE" },
  { id: "w5", name: "Kho trung tâm", code: "K5", branchId: null, status: "ACTIVE" }
] as InventoryWarehouse[]
const branchSelect = () => screen.getByRole("combobox", { name: /Chi nhánh/ })
const warehouseSelect = () => screen.getByRole("combobox", { name: /Kho (xuất hàng|nguồn)/ })
// the first option is the "choose" placeholder (happy-dom reports its text as its value)
const offered = () =>
  within(warehouseSelect()).getAllByRole("option").slice(1).map((o) => (o as HTMLOptionElement).value)
const lazada = (props: Partial<Parameters<typeof LazadaConnectionModal>[0]> = {}) => (
  <LazadaConnectionModal
    branches={twoBranches}
    warehouses={mixed}
    pending={false}
    onClose={noop}
    onSubmit={vi.fn()}
    {...props}
  />
)
const woo = (props: Partial<Parameters<typeof WooCommerceConnectModal>[0]> = {}) => (
  <WooCommerceConnectModal
    branches={twoBranches}
    warehouses={mixed}
    onClose={noop}
    onConnected={noop}
    {...props}
  />
)
const noWarehouse = /Chi nhánh này chưa có kho/

describe("only the chosen branch's active warehouses are offered", () => {
  it("Lazada form filters by branch and clears the choice when the branch changes", () => {
    render(lazada())
    expect(offered()).toEqual(["w1", "w2"])
    expect(warehouseSelect()).toHaveValue("w2")
    fireEvent.change(branchSelect(), { target: { value: "b2" } })
    expect(offered()).toEqual(["w3"])
    expect(warehouseSelect()).toHaveDisplayValue("Chọn kho")
  })

  it("WooCommerce form offers no central or inactive warehouse", () => {
    render(woo())
    expect(offered()).toEqual(["w1", "w2"])
  })

  it.each([
    ["Lazada", lazada],
    ["WooCommerce", woo]
  ])("%s form says when the branch has no warehouse", (_n, form) => {
    render(form())
    expect(screen.queryByText(noWarehouse)).toBeNull()
    fireEvent.change(branchSelect(), { target: { value: "b3" } })
    expect(screen.getByText(noWarehouse)).toBeInTheDocument()
  })

  it.each([
    ["Lazada", lazada],
    ["WooCommerce", woo]
  ])("%s form reports a failed warehouse request, not an empty branch", (_n, form) => {
    render(form({ warehouses: [], warehousesError: true }))
    expect(screen.getByText(/Không tải được danh sách kho/)).toBeInTheDocument()
    expect(screen.queryByText(noWarehouse)).toBeNull()
  })

  it.each([
    ["Lazada", lazada],
    ["WooCommerce", woo]
  ])("%s form removes the missing-warehouse error once one is chosen", (_n, form) => {
    render(form())
    fireEvent.change(warehouseSelect(), { target: { value: "" } })
    fireEvent.submit(document.querySelector("form")!)
    expect(screen.getByText(/Vui lòng chọn kho/)).toBeInTheDocument()
    fireEvent.change(warehouseSelect(), { target: { value: "w1" } })
    expect(screen.queryByText(/Vui lòng chọn kho/)).toBeNull()
  })

  it("edit form drops a saved warehouse of another branch", () => {
    render(
      <ConnectionSyncConfigModal
        connection={{ id: "c1", shopName: "S", branchId: "b3", warehouseId: "w1" } as ChannelConnection}
        warehouses={mixed}
        pending={false}
        onClose={noop}
        onSave={vi.fn()}
      />
    )
    expect(offered()).toEqual([])
    expect(warehouseSelect()).toHaveDisplayValue("Chọn kho")
    expect(screen.getByText(noWarehouse)).toBeInTheDocument()
  })
})
