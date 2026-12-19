import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { NotificationForm } from "./NotificationScreens"
import { adminApi } from "@/api/admin"

vi.mock("@/config/env-config", () => ({ USE_MOCK_ADMIN: true, API_URL: "https://example.test/platform/api/v1", GATEWAY_URL: "https://example.test" }))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn().mockResolvedValue(undefined)
}))
vi.mock("@/api/admin", () => ({
  adminApi: { saveNotificationDraft: vi.fn(), sendNotification: vi.fn(), deleteNotification: vi.fn() },
  adminQueryOptions: {
    notificationDetail: (id: string) => ({ queryKey: ["admin", "notification-detail", id], enabled: Boolean(id), queryFn: async () => ({ id, title: "Thông báo", content: "Nội dung", type: "Bảo trì", audience: "Toàn bộ doanh nghiệp", audienceConfig: { type: "all" }, status: "Bản nháp", sentAt: "Vừa lưu", scheduledAt: null }) }),
    plans: () => ({ queryKey: ["admin", "plans"], queryFn: async () => [] }),
    businesses: () => ({ queryKey: ["admin", "businesses"], queryFn: async () => [
      { subscriptionId: "tenant-1", name: "Thời Trang Việt" },
      { subscriptionId: "tenant-2", name: "Bách Hóa Sài Gòn" }
    ] })
  }
}))

describe("announcement form delivery", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.history.replaceState(null, "", "/admin/notification-new")
    vi.mocked(adminApi.saveNotificationDraft).mockResolvedValue({ id: "saved-draft", title: "Thông báo", content: "Nội dung", type: "Bảo trì", audience: "Toàn bộ doanh nghiệp", status: "Bản nháp", sentAt: "Vừa lưu" })
  })
  afterEach(cleanup)
  const mount = () => {
    const notify = vi.fn()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    render(<QueryClientProvider client={client}><NotificationForm notify={notify} /></QueryClientProvider>)
    fireEvent.change(screen.getByLabelText("Tiêu đề"), { target: { value: "Thông báo" } })
    fireEvent.change(screen.getByLabelText("Nội dung"), { target: { value: "Nội dung" } })
    return notify
  }

  it("saves a draft without delivering it", async () => {
    const history = vi.spyOn(window.history, "replaceState")
    const notify = mount()
    fireEvent.click(screen.getByRole("button", { name: "Lưu bản nháp" }))
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Đã lưu bản nháp"))
    expect(adminApi.sendNotification).not.toHaveBeenCalled()
    expect(history).toHaveBeenCalledWith(null, "", "/admin/notification-new?notificationId=saved-draft")
    history.mockRestore()
  })

  it("retains the saved id after a send error and reuses it on retry", async () => {
    vi.mocked(adminApi.sendNotification).mockRejectedValueOnce(new Error("Mất kết nối")).mockResolvedValueOnce(undefined)
    const notify = mount()
    fireEvent.click(screen.getByRole("button", { name: "Gửi thông báo" }))
    await waitFor(() => expect(notify).toHaveBeenCalledWith("Mất kết nối"))
    const button = await screen.findByRole("button", { name: "Gửi thông báo" })
    await waitFor(() => expect(button).not.toBeDisabled())
    fireEvent.click(button)
    await waitFor(() => expect(adminApi.sendNotification).toHaveBeenCalledTimes(2))
    expect(adminApi.saveNotificationDraft).toHaveBeenNthCalledWith(2, expect.objectContaining({ title: "Thông báo" }), "saved-draft")
    expect(adminApi.sendNotification).toHaveBeenLastCalledWith("saved-draft", undefined)
  })

  it("uses a compact searchable business picker and keeps selected businesses visible", async () => {
    mount()
    fireEvent.change(screen.getByLabelText("Đối tượng nhận"), { target: { value: "tenants" } })

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Chọn doanh nghiệp (tối đa 500)" }))
    fireEvent.change(screen.getByRole("searchbox", { name: "Tìm doanh nghiệp" }), { target: { value: "Bách Hóa" } })
    fireEvent.click(await screen.findByRole("option", { name: "Bách Hóa Sài Gòn" }))

    expect(screen.getByText("Đã chọn 1 doanh nghiệp")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Bỏ chọn Bách Hóa Sài Gòn" })).toBeInTheDocument()
    expect(screen.queryByRole("option", { name: "Thời Trang Việt" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Đóng" }))
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Bỏ chọn Bách Hóa Sài Gòn" })).toBeInTheDocument()
  })
})
