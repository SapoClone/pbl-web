import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { AxiosError, type AxiosResponse } from "axios"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as customersApi from "@/api/customer/customers"
import * as crmApi from "@/api/customer/crm"
import { queryClient } from "@/api/tanstack-query"
import { ToastViewport, useToastStore } from "@/components/ui/toast"
import { CustomersPage } from "./CustomersPage"

vi.mock("@/api/customer/customers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/customer/customers")>()),
  listCustomers: vi.fn(),
  createCustomer: vi.fn(),
  updateCustomer: vi.fn(),
  deleteCustomer: vi.fn()
}))
vi.mock("@/api/customer/crm", () => ({
  listCustomerGroups: vi.fn().mockResolvedValue([]),
  listMembershipTiers: vi.fn().mockResolvedValue([]),
  getLoyaltySettings: vi.fn().mockRejectedValue(new Error("x")),
  assignCustomerGroup: vi.fn()
}))
vi.mock("@/api/customer/health", () => ({ getCustomerHealth: vi.fn().mockResolvedValue({}) }))

const row = { id: "c1", code: "KH001", name: "Nguyễn Hoa", phone: "0901234501", status: "ACTIVE", createdAt: "2026-12-01T00:00:00Z" }

const apiError = (message: string) =>
  new AxiosError("fail", "ERR", undefined, undefined, { status: 409, data: { message } } as AxiosResponse)

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CustomersPage />
      <ToastViewport />
    </QueryClientProvider>
  )

const submitNewCustomer = () => {
  fireEvent.click(screen.getByRole("button", { name: "Thêm khách hàng" }))
  fireEvent.change(screen.getByLabelText("Họ và tên *"), { target: { value: "Trần Lỗi" } })
  fireEvent.change(screen.getByLabelText("Số điện thoại *"), { target: { value: "0909999999" } })
  fireEvent.click(screen.getByRole("button", { name: "Lưu khách hàng" }))
}

describe("CustomersPage", () => {
  beforeEach(() => {
    queryClient.clear()
    useToastStore.setState({ toasts: [] })
    window.history.replaceState({}, "", "/customers")
    vi.mocked(customersApi.listCustomers).mockReset().mockResolvedValue({ items: [row], total: 1, page: 1, limit: 100 })
    vi.mocked(customersApi.createCustomer).mockReset()
    vi.mocked(customersApi.updateCustomer).mockReset()
    vi.mocked(customersApi.deleteCustomer).mockReset()
    vi.mocked(crmApi.assignCustomerGroup).mockReset()
  })

  it("opens again after it has already filled the query cache", async () => {
    const first = mount()
    await screen.findByText("Nguyễn Hoa")
    first.unmount()

    mount()
    expect(screen.getByText("Nguyễn Hoa")).toBeInTheDocument()
  })

  it("shows the server error and keeps the list when creating fails", async () => {
    vi.mocked(customersApi.createCustomer).mockRejectedValue(apiError("Số điện thoại đã được dùng"))
    mount()
    await screen.findByText("Nguyễn Hoa")
    submitNewCustomer()

    expect(await screen.findByText("Số điện thoại đã được dùng")).toBeInTheDocument()
    expect(screen.queryByText("Trần Lỗi")).not.toBeInTheDocument()
    expect(screen.queryByText(/Đã (tạo|thêm) khách hàng/)).not.toBeInTheDocument()
  })

  it("shows the server error and keeps the old row when updating fails", async () => {
    vi.mocked(customersApi.updateCustomer).mockRejectedValue(apiError("Hồ sơ đã bị người khác sửa"))
    mount()
    await screen.findByText("Nguyễn Hoa")
    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa Nguyễn Hoa" }))
    fireEvent.change(screen.getByLabelText("Họ và tên *"), { target: { value: "Tên Mới" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))

    expect(await screen.findByText("Hồ sơ đã bị người khác sửa")).toBeInTheDocument()
    expect(screen.getByText("Nguyễn Hoa")).toBeInTheDocument()
    expect(screen.queryByText("Tên Mới")).not.toBeInTheDocument()
  })

  it("shows the server error and keeps the row when deleting fails", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true)
    vi.mocked(customersApi.deleteCustomer).mockRejectedValue(apiError("Khách đang có công nợ"))
    mount()
    await screen.findByText("Nguyễn Hoa")
    fireEvent.click(screen.getByRole("button", { name: "Xóa Nguyễn Hoa" }))

    const alert = await screen.findByRole("alert")
    expect(within(alert).getByText("Khách đang có công nợ")).toBeInTheDocument()
    expect(screen.getByText("Nguyễn Hoa")).toBeInTheDocument()
    expect(screen.queryByText(/Đã xóa hồ sơ/)).not.toBeInTheDocument()
  })

  it("loads fresh data after a create, not the cached old list", async () => {
    vi.mocked(customersApi.createCustomer).mockResolvedValue({ ...row, id: "c2", name: "Trần Lỗi", phone: "0909999999" })
    const first = mount()
    await screen.findByText("Nguyễn Hoa")
    submitNewCustomer()
    await screen.findByText("Trần Lỗi")
    first.unmount()

    mount()
    await waitFor(() => expect(customersApi.listCustomers).toHaveBeenCalledTimes(2))
  })
})
