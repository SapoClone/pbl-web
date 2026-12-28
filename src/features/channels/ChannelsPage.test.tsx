import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  buildMarketplaceWebhookUrl,
  extractOAuthCodeAndState,
  parseLazadaShopSku
} from "@/api/integration"
import { OrderTable } from "@/features/orders/OrderTable"
import { navigation } from "@/shared/navigation/navigation"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { CHANNEL_TABS, ChannelsPage } from "./ChannelsPage"

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false }
    }
  })
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  )
}

describe("Lazada integration utilities & Omnichannel features", () => {
  beforeEach(() => {
    useStoreAuth.setState({
      tokens: {
        userId: "demo-user-01",
        accessToken: "demo-access-token",
        refreshToken: "demo-refresh-token",
        tokenExpires: Date.now() + 3600_000,
        tenantId: "00000000-0000-4000-8000-000000000001",
        tenants: [],
        isDemo: true
      }
    })
  })

  it("parses Lazada canonical ShopSku format <item_id>_<platform>-<sku_id>", () => {
    expect(parseLazadaShopSku("13504402059_VNAMZ-117553898643")).toEqual({
      itemId: "13504402059",
      skuId: "117553898643"
    })
    expect(parseLazadaShopSku("  99887766_SG-55443322 ")).toEqual({
      itemId: "99887766",
      skuId: "55443322"
    })
    expect(parseLazadaShopSku("")).toEqual({
      itemId: "",
      skuId: ""
    })
  })

  it("extracts authorization code and state from Lazada OAuth callback URL or raw code", () => {
    const callbackUrl =
      "https://api.sapo.makeasy.id.vn/api/v1/integrations/lazada/callback?code=0_128491_xYz987&state=eyJ2IjoidjEifQ.hmacSig"
    expect(extractOAuthCodeAndState(callbackUrl)).toEqual({
      code: "0_128491_xYz987",
      state: "eyJ2IjoidjEifQ.hmacSig"
    })
    expect(extractOAuthCodeAndState("0_999888_rawCodeOnly")).toEqual({
      code: "0_999888_rawCodeOnly"
    })
  })

  it("builds marketplace webhook URL correctly", () => {
    expect(
      buildMarketplaceWebhookUrl(
        "LAZADA",
        "ck_lazada_abc123",
        "https://api.sapo.makeasy.id.vn/"
      )
    ).toBe(
      "https://api.sapo.makeasy.id.vn/integration/webhooks/v1/lazada/ck_lazada_abc123"
    )
  })

  it("renders Lazada integration hub, switches tabs, and supports OAuth + SKU mapping + conflict resolution", async () => {
    renderWithQueryClient(<ChannelsPage />)

    expect(
      screen.getByRole("heading", { level: 1, name: "Kênh bán hàng" })
    ).toBeInTheDocument()
    expect(screen.getByText("Mộc Store Official Lazada")).toBeInTheDocument()

    // Navigate to SKU Mappings tab and test ShopSku auto-parser + price comparison
    fireEvent.click(screen.getByText("Ghép SKU"))
    expect(
      screen.getByText("Bình giữ nhiệt Terra 500ml Chính Hãng")
    ).toBeInTheDocument()
    expect(screen.getAllByText("Khớp giá bán lẻ").length).toBeGreaterThan(0)

    fireEvent.click(screen.getByText("Liên kết mã hàng (SKU) mới"))
    const shopSkuInput = screen.getByPlaceholderText(
      "VD: 13504402059_VNAMZ-117553898643"
    )
    fireEvent.change(shopSkuInput, {
      target: { value: "13509998888_VNAMZ-11750001111" }
    })

    expect(screen.getByPlaceholderText("VD: 13504402059")).toHaveValue(
      "13509998888"
    )
    expect(screen.getByPlaceholderText("VD: 117553898643")).toHaveValue(
      "11750001111"
    )

    fireEvent.click(screen.getByText("Lưu ánh xạ SKU"))
    await waitFor(() => {
      expect(
        screen.getByText(/Đã ghép SKU/i)
      ).toBeInTheDocument()
    })

    // Navigate to Conflicts tab and resolve open SKU_UNMAPPED conflict
    fireEvent.click(screen.getByText("Xung đột"))
    expect(screen.getByText("CNF-000004")).toBeInTheDocument()
    // the demo also holds an open conflict of a non-Lazada channel
    expect(screen.getByText("CNF-000005")).toBeInTheDocument()
    const lazadaRow = screen.getByText("CNF-000004").closest("tr") as HTMLElement
    fireEvent.click(within(lazadaRow).getByText("Xử lý & Ánh xạ"))
    fireEvent.click(screen.getByText("Xác nhận xử lý"))

    await waitFor(() => {
      expect(
        screen.getByText(/Đã xử lý xung đột, tạo ánh xạ SKU/i)
      ).toBeInTheDocument()
    })
  })

  it("shows the catalog image next to the internal product, not the marketplace one", () => {
    renderWithQueryClient(<ChannelsPage />)
    fireEvent.click(screen.getByText("Ghép SKU"))

    const row = screen
      .getByText("Bình giữ nhiệt Terra 500ml Chính Hãng")
      .closest("tr") as HTMLElement
    const [, marketplaceCell, , internalCell] = within(row).getAllByRole("cell")
    expect(marketplaceCell.querySelector("img")).toBeNull()
    expect(internalCell.querySelector("img")).toBeInTheDocument()
  })

  it("keeps sidebar sub-items in sync with the page tabs", () => {
    const channelsNav = navigation.find((item) => item.to === "/channels")
    expect(channelsNav?.label).toBe("Kênh bán hàng")
    expect(channelsNav?.children).toEqual(
      CHANNEL_TABS.map((t) => ({ label: t.label, tab: t.id }))
    )
    const labels = [
      channelsNav?.label,
      ...(channelsNav?.children ?? []).map((c) => c.label)
    ].join(" ")
    expect(labels).not.toMatch(/Lazada|Shopee|WooCommerce/)
  })

  it("adds a channel through one provider picker that opens the provider's connect modal", () => {
    renderWithQueryClient(<ChannelsPage />)
    expect(screen.queryByText("Thêm gian hàng Lazada")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Thêm kênh" }))
    const picker = screen.getByRole("dialog", { name: "Thêm kênh bán hàng" })
    expect(within(picker).getByText("Lazada")).toBeInTheDocument()
    expect(within(picker).queryByText("Shopee")).not.toBeInTheDocument()
    expect(within(picker).getByText(/Nhận đơn hàng từ website/)).toBeInTheDocument()

    fireEvent.click(within(picker).getByText("Lazada"))
    expect(
      screen.queryByRole("dialog", { name: "Thêm kênh bán hàng" })
    ).not.toBeInTheDocument()
    expect(screen.getByText("Kết nối gian hàng Lazada")).toBeInTheDocument()
    expect(screen.queryByText(/Shopee/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }))

    fireEvent.click(screen.getByRole("button", { name: "Thêm kênh" }))
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: "Thêm kênh bán hàng" })
      ).getByText("WooCommerce")
    )
    expect(screen.getByPlaceholderText("cs_...")).toHaveAttribute(
      "type",
      "password"
    )
  })

  it("filters connections by provider and hides OAuth/token actions for WooCommerce", async () => {
    renderWithQueryClient(<ChannelsPage />)

    // Add a WooCommerce connection (demo mode creates it locally)
    fireEvent.click(screen.getByRole("button", { name: "Thêm kênh" }))
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: "Thêm kênh bán hàng" })
      ).getByText("WooCommerce")
    )
    fireEvent.change(screen.getByPlaceholderText("https://shop.example.com"), {
      target: { value: "https://woo.example.com" }
    })
    fireEvent.change(screen.getByPlaceholderText("ck_..."), {
      target: { value: "ck_demo" }
    })
    fireEvent.change(screen.getByPlaceholderText("cs_..."), {
      target: { value: "cs_demo" }
    })
    fireEvent.click(screen.getByRole("button", { name: "Kết nối" }))
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "woo.example.com" })).toBeInTheDocument()
    )

    const filter = screen.getByRole("group", { name: "Lọc theo kênh" })
    fireEvent.click(within(filter).getByRole("button", { name: /WooCommerce/ }))
    expect(screen.getByRole("heading", { name: "woo.example.com" })).toBeInTheDocument()
    expect(
      screen.queryByText("Mộc Store Official Lazada")
    ).not.toBeInTheDocument()
    expect(screen.queryByText("Cấp lại quyền")).not.toBeInTheDocument()
    expect(screen.queryByText(/^Ủy quyền/)).not.toBeInTheDocument()

    const wooCard = screen
      .getByRole("heading", { name: "woo.example.com" })
      .closest("article") as HTMLElement
    // WooCommerce pushes stock and lists products too
    expect(within(wooCard).getByText("Cấu hình đồng bộ")).toBeInTheDocument()
    expect(within(wooCard).getByText("Gợi ý nối SKU")).toBeInTheDocument()
    expect(within(wooCard).getByText("Dự phòng / Đẩy tồn")).toBeInTheDocument()
    expect(within(wooCard).getByText("Đẩy tồn kho")).toBeInTheDocument()
    expect(within(wooCard).getByText("Tải đơn hàng")).toBeInTheDocument()

    fireEvent.click(within(wooCard).getByText("Webhook & Health"))
    await waitFor(() =>
      expect(screen.getByText(/bạn không cần cấu hình thêm/)).toBeInTheDocument()
    )
    expect(
      screen.queryByText("Gia hạn phiên kết nối ngay")
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole("button", { name: "Đóng" })[0])

    fireEvent.click(within(filter).getByRole("button", { name: /Lazada/ }))
    expect(screen.getByText("Mộc Store Official Lazada")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "woo.example.com" })).not.toBeInTheDocument()
    expect(screen.getByText("Cấp lại quyền")).toBeInTheDocument()

    expect(within(filter).queryByRole("button", { name: /Shopee/ })).not.toBeInTheDocument()
  })

  it("shows both channels in the demo and only offers the Lazada ShopSKU helper for Lazada", () => {
    renderWithQueryClient(<ChannelsPage />)
    expect(screen.getByText("Mộc Store Official Lazada")).toBeInTheDocument()
    expect(screen.queryByText(/Shopee/)).not.toBeInTheDocument()
    expect(screen.getByText("Mộc Store Website")).toBeInTheDocument()

    fireEvent.click(screen.getByText("Ghép SKU"))
    fireEvent.click(screen.getByText("Liên kết mã hàng (SKU) mới"))
    const shopSku = "VD: 13504402059_VNAMZ-117553898643"
    expect(screen.getByPlaceholderText(shopSku)).toBeInTheDocument()
    const dialog = screen.getByPlaceholderText(shopSku).closest("form") as HTMLElement
    fireEvent.change(within(dialog).getByRole("combobox", { name: /Gian hàng/ }), {
      target: { value: "77777777-7777-4777-8777-777777777773" }
    })
    expect(screen.queryByPlaceholderText(shopSku)).not.toBeInTheDocument()
  })

  it("WooCommerce card: disconnect with confirm, then reconnect; never shows the Lazada authorize button", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true)
    renderWithQueryClient(<ChannelsPage />)

    const connectStore = async (name: string) => {
      fireEvent.change(screen.getByPlaceholderText("ck_..."), {
        target: { value: "ck_demo" }
      })
      fireEvent.change(screen.getByPlaceholderText("cs_..."), {
        target: { value: "cs_demo" }
      })
      fireEvent.click(
        within(screen.getByRole("dialog", { name: /WooCommerce/ })).getByRole(
          "button",
          { name }
        )
      )
    }

    fireEvent.click(screen.getByRole("button", { name: "Thêm kênh" }))
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: "Thêm kênh bán hàng" })
      ).getByText("WooCommerce")
    )
    fireEvent.change(screen.getByPlaceholderText("https://shop.example.com"), {
      target: { value: "https://woo.example.com" }
    })
    await connectStore("Kết nối")
    const card = (
      await screen.findByRole("heading", { name: "woo.example.com" })
    ).closest("article") as HTMLElement

    expect(within(card).getByRole("button", { name: /Cập nhật key/ })).toBeInTheDocument()
    expect(within(card).queryByText(/^Ủy quyền/)).not.toBeInTheDocument()

    // Cập nhật key: modal is prefilled and the site is read-only
    fireEvent.click(within(card).getByRole("button", { name: /Cập nhật key/ }))
    const site = screen.getByPlaceholderText("https://shop.example.com")
    expect(site).toHaveValue("https://woo.example.com")
    expect(site).toHaveAttribute("readonly")
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }))

    // Ngắt kết nối asks for confirmation first
    confirmSpy.mockReturnValueOnce(false)
    fireEvent.click(within(card).getByRole("button", { name: /Ngắt kết nối/ }))
    expect(within(card).queryByText("Đã ngắt kết nối")).not.toBeInTheDocument()
    fireEvent.click(within(card).getByRole("button", { name: /Ngắt kết nối/ }))
    await waitFor(() =>
      expect(within(card).getByText("Đã ngắt kết nối")).toBeInTheDocument()
    )

    // A disconnected store can only be reconnected (no disconnect, no Lazada authorize)
    expect(within(card).queryByRole("button", { name: /Ngắt kết nối/ })).not.toBeInTheDocument()
    expect(within(card).queryByText(/^Ủy quyền/)).not.toBeInTheDocument()
    fireEvent.click(within(card).getByRole("button", { name: "Kết nối lại" }))
    await connectStore("Kết nối lại")
    await waitFor(() =>
      expect(within(card).queryByText("Đã ngắt kết nối")).not.toBeInTheDocument()
    )
    expect(within(card).getByRole("button", { name: /Cập nhật key/ })).toBeInTheDocument()
    confirmSpy.mockRestore()
  })

  it("displays Lazada channel badges and external order codes in OrderTable", () => {
    renderWithQueryClient(<OrderTable />)
    expect(screen.getByText(/LZD-5088776655/i)).toBeInTheDocument()
    expect(screen.getAllByText("Lazada").length).toBeGreaterThan(0)
  })
})
