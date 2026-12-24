import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { AxiosError, type AxiosResponse } from "axios"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  buildConnectWooCommerceInput,
  mapWooCommerceError,
  validateWooCommerceForm,
  type WooCommerceFormValues
} from "@/api/integration"
import type { ChannelConnection } from "@/api/integration"
import type { InventoryWarehouse } from "@/api/inventory/warehouses"
import type { Branch } from "@/api/platform/branches"
import { WooCommerceConnectModal } from "./WooCommerceConnectModal"

const connectMock = vi.hoisted(() => vi.fn())
vi.mock("@/api/integration/woocommerce", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/api/integration/woocommerce")>()
  return { ...actual, connectWooCommerce: connectMock }
})

const SECRET = "cs_supersecretvalue123"

const valid: WooCommerceFormValues = {
  siteUrl: "https://shop.example.com",
  consumerKey: "ck_abc",
  consumerSecret: SECRET,
  shopName: "",
  branchId: "b1",
  warehouseId: "w1"
}

function axiosError(status: number, message = "") {
  return new AxiosError("fail", undefined, undefined, undefined, {
    status,
    data: { message }
  } as AxiosResponse)
}

describe("validateWooCommerceForm", () => {
  it("accepts valid values", () => {
    expect(validateWooCommerceForm(valid)).toEqual({})
  })
  it("rejects http, bad key/secret prefixes and missing branch", () => {
    const errors = validateWooCommerceForm({
      ...valid,
      siteUrl: "http://shop.example.com",
      consumerKey: "xx_1",
      consumerSecret: "yy_1",
      branchId: "",
      warehouseId: ""
    })
    expect(Object.keys(errors).sort()).toEqual([
      "branchId",
      "consumerKey",
      "consumerSecret",
      "siteUrl",
      "warehouseId"
    ])
  })
  it("rejects a non-URL", () => {
    expect(validateWooCommerceForm({ ...valid, siteUrl: "shop" }).siteUrl).toBeTruthy()
  })
  it("builds a body without empty optionals", () => {
    expect(buildConnectWooCommerceInput(valid)).toEqual({
      siteUrl: "https://shop.example.com",
      consumerKey: "ck_abc",
      consumerSecret: SECRET,
      branchId: "b1",
      warehouseId: "w1"
    })
  })
})

describe("mapWooCommerceError", () => {
  it("maps 401 and 403 to the Read/Write key permission hint", () => {
    for (const status of [401, 403]) {
      expect(mapWooCommerceError(axiosError(status))).toMatch(/Read\/Write/)
    }
  })
  it("maps 503 REST API missing", () => {
    expect(mapWooCommerceError(axiosError(503, "REST API not found"))).toMatch(
      /Permalinks/
    )
  })
  it("maps 503 webhook base URL", () => {
    expect(
      mapWooCommerceError(axiosError(503, "Webhook base URL is not configured"))
    ).toMatch(/webhook/)
  })
  it("maps 422 currency, https, private address", () => {
    expect(mapWooCommerceError(axiosError(422, "Store currency must be VND"))).toMatch(/VND/)
    expect(mapWooCommerceError(axiosError(422, "siteUrl must use https"))).toMatch(/https/)
    expect(
      mapWooCommerceError(axiosError(422, "private address not allowed"))
    ).toMatch(/công khai/)
  })
  it("falls back for unknown errors", () => {
    expect(mapWooCommerceError(new Error("x"))).toMatch(/Không thể kết nối/)
  })
})

describe("WooCommerceConnectModal", () => {
  const branches = [{ id: "b1", name: "CN1" }] as Branch[]
  const warehouses = [{ id: "w1", name: "Kho 1", branchId: "b1" }] as InventoryWarehouse[]
  beforeEach(() => {
    connectMock.mockReset()
  })

  function fill() {
    fireEvent.change(screen.getByPlaceholderText("https://shop.example.com"), {
      target: { value: valid.siteUrl }
    })
    fireEvent.change(screen.getByPlaceholderText("ck_..."), {
      target: { value: valid.consumerKey }
    })
    fireEvent.change(screen.getByPlaceholderText("cs_..."), {
      target: { value: SECRET }
    })
  }

  it("uses a password input and never leaks the secret on error or logs", async () => {
    const spies = (["log", "error", "warn", "info"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined)
    )
    connectMock.mockRejectedValue(axiosError(401))
    render(
      <WooCommerceConnectModal
        branches={branches}
        warehouses={warehouses}
        onClose={() => undefined}
        onConnected={() => undefined}
      />
    )
    expect(screen.getByPlaceholderText("cs_...")).toHaveAttribute("type", "password")
    fill()
    fireEvent.click(screen.getByRole("button", { name: "Kết nối" }))
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument())
    expect(screen.getByRole("alert").textContent).not.toContain(SECRET)
    expect(document.body.innerHTML).not.toContain(SECRET)
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(SECRET)
    }
    spies.forEach((s) => s.mockRestore())
  })

  it("submits the secret once and clears the input on success", async () => {
    connectMock.mockResolvedValue({ id: "c1", shopName: "S" })
    const onConnected = vi.fn()
    render(
      <WooCommerceConnectModal
        branches={branches}
        warehouses={warehouses}
        onClose={() => undefined}
        onConnected={onConnected}
      />
    )
    fill()
    fireEvent.click(screen.getByRole("button", { name: "Kết nối" }))
    await waitFor(() => expect(onConnected).toHaveBeenCalled())
    expect(connectMock).toHaveBeenCalledWith(
      expect.objectContaining({ consumerSecret: SECRET, branchId: "b1" })
    )
    expect(screen.getByPlaceholderText("cs_...")).toHaveValue("")
  })

  it("changes the key of an existing store: site read-only and prefilled, only key/secret typed", async () => {
    connectMock.mockResolvedValue({ id: "c1", shopName: "Shop A" })
    const onConnected = vi.fn()
    const connection = {
      id: "c1",
      provider: "WOOCOMMERCE",
      externalShopId: "https://shop.example.com",
      shopName: "Shop A",
      branchId: "b1",
      warehouseId: null,
      status: "CONNECTED"
    } as unknown as ChannelConnection
    render(
      <WooCommerceConnectModal
        branches={branches}
        warehouses={warehouses}
        connection={connection}
        onClose={() => undefined}
        onConnected={onConnected}
      />
    )
    const site = screen.getByPlaceholderText("https://shop.example.com")
    expect(site).toHaveValue("https://shop.example.com")
    expect(site).toHaveAttribute("readonly")
    expect(screen.getByDisplayValue("Shop A")).toBeInTheDocument()
    expect(screen.getByDisplayValue("CN1")).toBeInTheDocument()
    expect(screen.getByRole("heading")).toHaveTextContent(/Cập nhật khóa/)

    fireEvent.change(screen.getByPlaceholderText("ck_..."), {
      target: { value: "ck_new" }
    })
    fireEvent.change(screen.getByPlaceholderText("cs_..."), {
      target: { value: SECRET }
    })
    fireEvent.click(screen.getByRole("button", { name: "Cập nhật key" }))
    await waitFor(() => expect(onConnected).toHaveBeenCalled())
    expect(connectMock).toHaveBeenCalledWith({
      siteUrl: "https://shop.example.com",
      consumerKey: "ck_new",
      consumerSecret: SECRET,
      shopName: "Shop A",
      branchId: "b1",
      warehouseId: "w1"
    })
    expect(document.body.innerHTML).not.toContain(SECRET)
  })

  it("labels the submit 'Kết nối lại' for a disconnected store", () => {
    render(
      <WooCommerceConnectModal
        branches={branches}
        warehouses={warehouses}
        connection={
          {
            id: "c1",
            externalShopId: "shop.example.com",
            shopName: "Shop A",
            branchId: "b1",
            status: "DISCONNECTED"
          } as unknown as ChannelConnection
        }
        onClose={() => undefined}
        onConnected={() => undefined}
      />
    )
    expect(screen.getByRole("button", { name: "Kết nối lại" })).toBeInTheDocument()
    expect(screen.getByPlaceholderText("https://shop.example.com")).toHaveValue(
      "https://shop.example.com"
    )
  })

  it("blocks submit on invalid input", () => {
    render(
      <WooCommerceConnectModal
        branches={branches}
        warehouses={warehouses}
        onClose={() => undefined}
        onConnected={() => undefined}
      />
    )
    fireEvent.click(screen.getByRole("button", { name: "Kết nối" }))
    expect(connectMock).not.toHaveBeenCalled()
    expect(screen.getByText("Consumer key phải bắt đầu bằng ck_.")).toBeInTheDocument()
  })

  it("shows the Vietnamese guide", () => {
    render(
      <WooCommerceConnectModal
        branches={branches}
        warehouses={warehouses}
        onClose={() => undefined}
        onConnected={() => undefined}
      />
    )
    fireEvent.click(screen.getByText("Xem hướng dẫn kết nối"))
    expect(screen.getByTestId("woo-guide").textContent).toContain("MAPPING_REQUIRED")
  })
})
