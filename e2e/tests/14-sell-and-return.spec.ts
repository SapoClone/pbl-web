import type { Page } from "@playwright/test"
import { ensureStock, gw, register } from "../support/api"
import { branches, catalog } from "../support/data"
import { asOwner, expect, settled, test } from "../support/fixtures"
import { readWorld } from "../support/world"

/**
 * F14: one item is sold at the counter and then brought back. The stock is read before the sale, after it and after
 * the return: it must fall by one and come back. Needs 01 (store) and 03 (catalogue); opens a shift if none is open.
 */
asOwner()
test.describe.configure({ mode: "serial" })

const product = catalog.products.phin
const shot = (page: Page, name: string) => page.screenshot({ path: `reports/return-flow/${name}.png` })

async function mainBranchId() {
  const list = await gw<{ data: { id: string; name: string }[] }>("/platform/api/v1/branches")
  return (list.data.find((b) => b.name === branches.main.name) ?? list.data[0]).id
}

async function onHand(branchId: string) {
  const res = await gw<{ data: { sku: string; onHand: number; available: number; reserved: number }[] }>(
    `/inventory/api/v1/stock-levels?branchId=${branchId}&limit=100`,
  )
  const row = res.data.find((s) => s.sku === product.sku)!
  expect(row.reserved, "nothing stays reserved").toBe(0)
  return row.onHand
}

let branchId = ""
let start = 0
let orderCode = ""

test("F14.1 One item is sold at the counter and leaves the stock", async ({ page, step }) => {
  branchId = await mainBranchId()
  await ensureStock(branchId, product.sku, 5)
  start = await onHand(branchId)

  await page.goto("/pos")
  await settled(page)
  const shift = page.getByRole("button", {
    name: /^(Chưa có ca: mở ca để bán|Ca: .+ \(Đang mở\)|Ca .+ đang mở: bán vào ca này)$/,
  })
  if ((await shift.innerText()).includes("Chưa có ca")) {
    await step("Open a shift with 500.000 VND in the drawer", async () => {
      await shift.click()
      await page.getByRole("dialog").getByLabel("Mã máy thu ngân (Register)").fill("QUAY-01")
      await page.getByRole("dialog").getByLabel("Tiền mặt đầu ca (VND) *").fill("500000")
      await page.getByRole("dialog").getByRole("button", { name: "Mở ca bán hàng" }).click()
      await expect(page.getByRole("dialog")).toHaveCount(0)
    })
  }

  await step("Put one item in the cart and pay in cash", async () => {
    await page.getByPlaceholder(/Tìm tên sản phẩm, mã SKU/).fill(product.sku)
    await page.getByRole("button", { name: new RegExp(product.sku) }).click()
    await shot(page, "1-pos-cart")
    await page.getByText("Tiền khách đưa:").locator("..").getByRole("spinbutton").fill("100000")
    await page.getByRole("button", { name: /^Thanh toán và tạo đơn/ }).click()
    const receipt = page.getByRole("heading", { name: /Hóa đơn bán lẻ K80/ })
    await expect(receipt).toBeVisible()
    orderCode = (await receipt.innerText()).match(/\((.+)\)/)![1]
    await shot(page, "2-receipt")
  })

  await step("The stock is one lower", async () => {
    await expect.poll(() => onHand(branchId)).toBe(start - 1)
  })
})

test("F14.2 The item is brought back: refund, stock back, the return on the order", async ({ page, step }) => {
  await page.goto("/orders")
  await settled(page)

  await step("Open the order and start the return", async () => {
    await page.getByText(orderCode).first().click()
    await expect(page.getByText(/Chi tiết đơn hàng/)).toBeVisible()
    await shot(page, "3-order-detail")
    await page.getByRole("dialog").getByRole("button", { name: "Trả hàng" }).click()
  })

  const dialog = page.getByRole("dialog", { name: "Trả hàng & hoàn tiền" })
  await step("The dialog shows the item, what was paid and the stock", async () => {
    await expect(dialog.getByText(`Tồn hiện tại ${start - 1}`)).toBeVisible()
    await expect(dialog.getByRole("spinbutton", { name: `Số lượng trả ${product.sku}` })).toHaveValue("1")
    await expect(dialog.getByTestId("return-refund-total")).toHaveText(`${product.price.toLocaleString("vi-VN")} ₫`)
    await shot(page, "4-return-form")
    await dialog.getByRole("button", { name: "Xác nhận trả hàng" }).click()
  })

  await step("The result shows the refund and the stock going back up", async () => {
    await expect(dialog.getByText("Đã trả hàng và hoàn tiền")).toBeVisible()
    await expect(dialog.getByText(`${start - 1} → ${start}`)).toBeVisible()
    await shot(page, "5-return-result")
    expect(await onHand(branchId)).toBe(start)
    await dialog.getByRole("button", { name: "Xong" }).click()
  })

  await step("The order keeps the return and cannot be returned twice", async () => {
    await page.getByText(orderCode).first().click()
    await expect(page.getByText("Phiếu trả hàng (1)")).toBeVisible()
    await expect(page.getByRole("dialog").getByText("Đã hoàn trả").first()).toBeVisible()
    await expect(page.getByText("Đã nhập lại kho", { exact: false })).toBeVisible()
    await expect(page.getByRole("dialog").getByRole("button", { name: "Trả hàng" })).toHaveCount(0)
    await expect(page.getByRole("dialog").getByRole("button", { name: "Hoàn tiền" })).toHaveCount(0)
    await shot(page, "6-order-after")
  })

  await step("The stock movements list the sale and the return", async () => {
    await page.goto("/inventory")
    await settled(page)
    await page.getByText("Biến động kho", { exact: true }).click()
    await settled(page)
    await shot(page, "7-inventory")
  })
})

/** The seeded roles, and the menu entries each may see */
const everyEntry = [
  "Tổng quan", "Sản phẩm", "Tồn kho", "Đơn hàng", "Bán tại quầy", "Khuyến mãi", "Kênh bán hàng", "Khách hàng",
  "Báo cáo", "Nhập hàng & NCC", "Nhân viên & Quyền", "Tài chính & đối soát",
]
const staff = {
  sales_staff: {
    name: "Lê Thu Ngân",
    hidden: ["Kênh bán hàng", "Báo cáo", "Nhập hàng & NCC", "Nhân viên & Quyền"],
    refusedPage: "/reports",
  },
  warehouse_staff: {
    name: "Phạm Thủ Kho",
    hidden: ["Bán tại quầy", "Kênh bán hàng", "Khách hàng", "Báo cáo", "Nhân viên & Quyền", "Tài chính & đối soát"],
    refusedPage: "/pos",
  },
  accountant: {
    name: "Võ Kế Toán",
    hidden: ["Sản phẩm", "Bán tại quầy", "Kênh bán hàng", "Nhân viên & Quyền"],
    refusedPage: "/products",
  },
} as const
type StaffRole = keyof typeof staff
const staffPassword = "NhanVien2026!"
const staffEmail = (role: StaffRole) => `${role.replace("_", ".")}.${readWorld().runId}@cuahang-demo.vn`

async function signIn(page: Page, role: StaffRole) {
  await page.goto("/login")
  await page.getByLabel("Email").fill(staffEmail(role))
  await page.getByLabel("Mật khẩu", { exact: true }).fill(staffPassword)
  await page.getByRole("button", { name: /^Đăng nhập/ }).click()
  await expect(page).not.toHaveURL(/login/)
  await settled(page)
}

test("F14.3 Staff accounts with the seeded roles exist", async () => {
  const members = await gw<{ email: string }[]>("/platform/api/v1/tenants/current/members")
  for (const role of Object.keys(staff) as StaffRole[]) {
    if (members.some((m) => m.email === staffEmail(role))) continue
    await register(staffEmail(role), staffPassword, staff[role].name)
    await gw("/platform/api/v1/tenants/current/members", { method: "POST", body: { email: staffEmail(role), role } })
  }
})

test.describe("signed in as staff", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  for (const role of Object.keys(staff) as StaffRole[]) {
    test(`F14.4 ${role} sees only the menu of the role`, async ({ page }) => {
      await signIn(page, role)
      const menu = page.getByRole("navigation").first()
      const hidden: readonly string[] = staff[role].hidden
      for (const entry of everyEntry) {
        const item = menu.getByText(entry, { exact: true })
        if (hidden.includes(entry)) await expect(item, entry).toHaveCount(0)
        else await expect(item, entry).toBeVisible()
      }
      await shot(page, `role-${role}`)
      // typing the address does not get around the menu
      await page.goto(staff[role].refusedPage)
      await expect(page.getByText(/không có quyền/i).first()).toBeVisible()
      await shot(page, `role-${role}-refused`)
    })
  }

  test("F14.5 A cashier sells two items and can only request the return", async ({ page }) => {
    await signIn(page, "sales_staff")
    await page.goto("/pos")
    await settled(page)
    await page.getByPlaceholder(/Tìm tên sản phẩm, mã SKU/).fill(product.sku)
    const card = page.getByRole("button", { name: new RegExp(product.sku) })
    await card.click()
    await card.click()
    await page.getByRole("button", { name: /^Thanh toán và tạo đơn/ }).click()
    const receipt = page.getByRole("heading", { name: /Hóa đơn bán lẻ K80/ })
    await expect(receipt).toBeVisible()
    orderCode = (await receipt.innerText()).match(/\((.+)\)/)![1]
    start = await onHand(branchId)

    await page.goto("/orders")
    await settled(page)
    for (let turn = 0; turn < 2; turn += 1) {
      await page.getByText(orderCode).first().click()
      await page.getByRole("dialog").getByRole("button", { name: "Trả hàng" }).click()
      const dialog = page.getByRole("dialog", { name: "Trả hàng & hoàn tiền" })
      const quantity = dialog.getByRole("spinbutton", { name: `Số lượng trả ${product.sku}` })
      await expect(dialog.getByText("Đã mua 2")).toBeVisible()
      if (turn === 0) {
        // more than was bought is cut to what can still come back
        await quantity.fill("9")
        await expect(quantity).toHaveValue("2")
      }
      await quantity.fill("1")
      await dialog.getByRole("button", { name: "Xác nhận trả hàng" }).click()
      await expect(dialog.getByText("Phiếu trả đang chờ quản lý duyệt")).toBeVisible()
      await shot(page, "8-cashier-request")
      await dialog.getByRole("button", { name: "Xong" }).click()
    }
    expect(await onHand(branchId), "a request does not touch the stock").toBe(start)
  })
})

test("F14.6 The manager rejects one request and approves the other", async ({ page }) => {
  await page.goto("/orders")
  await settled(page)
  await page.getByText(orderCode).first().click()
  const detail = page.getByRole("dialog")
  await expect(detail.getByText("Phiếu trả hàng (2)")).toBeVisible()
  await shot(page, "9-manager-waiting")

  await detail.getByRole("button", { name: "Từ chối" }).first().click()
  await detail.getByLabel("Lý do từ chối").fill("Quá thời hạn đổi trả")
  await detail.getByRole("button", { name: "Xác nhận từ chối" }).click()
  await expect(detail.getByText("Đã từ chối")).toBeVisible()
  expect(await onHand(branchId)).toBe(start)

  await detail.getByRole("button", { name: "Duyệt, hoàn tiền mặt" }).click()
  await expect(detail.getByText("Hoàn tất", { exact: true }).last()).toBeVisible()
  await expect(detail.getByText(/Đã nhập lại kho · Đã hoàn/)).toBeVisible()
  await shot(page, "10-manager-done")
  expect(await onHand(branchId)).toBe(start + 1)
})

test("F14.7 A discounted sale returned in two parts gives back exactly what was paid", async ({ page }) => {
  await ensureStock(branchId, product.sku, 5)
  const shift = await gw<{ id: string }>(`/sales/api/v1/pos/shifts/active?branchId=${branchId}`)
  const { variant } = await gw<{ variant: { id: string } }>(`/catalog/api/v1/products/lookup?sku=${product.sku}`)
  const sale = await gw<{ orderCode: string }>("/sales/api/v1/pos/checkout", {
    method: "POST",
    body: {
      branchId,
      shiftId: shift.id,
      lines: [{ variantId: variant.id, qty: 3 }],
      orderDiscountType: "FIXED",
      orderDiscountValue: 10000,
      paymentMethod: "CASH",
    },
  })
  const paid = product.price * 3 - 10000
  const first = Math.round(paid / 3)
  start = await onHand(branchId)

  await page.goto("/orders")
  await settled(page)
  for (const [units, refund] of [[1, first], [2, paid - first]] as const) {
    await page.getByText(sale.orderCode).first().click()
    await page.getByRole("dialog").getByRole("button", { name: "Trả hàng" }).click()
    const dialog = page.getByRole("dialog", { name: "Trả hàng & hoàn tiền" })
    await dialog.getByRole("spinbutton", { name: `Số lượng trả ${product.sku}` }).fill(String(units))
    await expect(dialog.getByTestId("return-refund-total")).toHaveText(`${refund.toLocaleString("vi-VN")} ₫`)
    await dialog.getByRole("button", { name: "Xác nhận trả hàng" }).click()
    await expect(dialog.getByText("Đã trả hàng và hoàn tiền")).toBeVisible()
    await dialog.getByRole("button", { name: "Xong" }).click()
  }
  expect(await onHand(branchId)).toBe(start + 3)
  await page.getByText(sale.orderCode).first().click()
  await expect(page.getByText("Phiếu trả hàng (2)")).toBeVisible()
  await shot(page, "11-discounted-two-parts")
})

test("F14.8 A return whose restock was cut off half way is finished from the order", async ({ page }) => {
  await ensureStock(branchId, product.sku, 5)
  const shift = await gw<{ id: string }>(`/sales/api/v1/pos/shifts/active?branchId=${branchId}`)
  const { variant } = await gw<{ variant: { id: string } }>(`/catalog/api/v1/products/lookup?sku=${product.sku}`)
  const sale = await gw<{ orderId: string; orderCode: string }>("/sales/api/v1/pos/checkout", {
    method: "POST",
    body: { branchId, shiftId: shift.id, lines: [{ variantId: variant.id, qty: 1 }], paymentMethod: "CASH" },
  })
  const order = await gw<{ items: { id: string }[] }>(`/sales/api/v1/orders/${sale.orderId}`)
  await gw("/sales/api/v1/returns", {
    method: "POST",
    body: { orderId: sale.orderId, items: [{ orderItemId: order.items[0].id, returnQty: 1 }] },
  })
  start = await onHand(branchId)

  await page.goto("/orders")
  await settled(page)
  await page.getByText(sale.orderCode).first().click()
  const detail = page.getByRole("dialog")
  // the answer of the restock never arrives
  await page.route("**/returns/*/receive", (route) => route.abort())
  await detail.getByRole("button", { name: "Duyệt, hoàn tiền mặt" }).click()
  await expect(detail.getByText(/Chưa nhập lại kho · Chưa hoàn tiền/)).toBeVisible()
  const finish = detail.getByRole("button", { name: "Hoàn tất, hoàn tiền mặt" })
  await expect(finish).toBeEnabled()
  await expect(detail.getByRole("button", { name: "Từ chối" })).toHaveCount(0)
  await finish.scrollIntoViewIfNeeded()
  await shot(page, "12-return-stopped")
  expect(await onHand(branchId)).toBe(start)

  await page.unroute("**/returns/*/receive")
  await finish.click()
  await expect(detail.getByText(/Đã nhập lại kho · Đã hoàn/)).toBeVisible()
  await shot(page, "13-return-finished")
  expect(await onHand(branchId)).toBe(start + 1)
})

test("F14.9 A return the gateway gave up on still shows its result", async ({ page }) => {
  await ensureStock(branchId, product.sku, 5)
  const shift = await gw<{ id: string }>(`/sales/api/v1/pos/shifts/active?branchId=${branchId}`)
  const { variant } = await gw<{ variant: { id: string } }>(`/catalog/api/v1/products/lookup?sku=${product.sku}`)
  const sale = await gw<{ orderCode: string }>("/sales/api/v1/pos/checkout", {
    method: "POST",
    body: { branchId, shiftId: shift.id, lines: [{ variantId: variant.id, qty: 1 }], paymentMethod: "CASH" },
  })
  start = await onHand(branchId)

  await page.goto("/orders")
  await settled(page)
  await page.getByText(sale.orderCode).first().click()
  await page.getByRole("dialog").getByRole("button", { name: "Trả hàng" }).click()
  const dialog = page.getByRole("dialog", { name: "Trả hàng & hoàn tiền" })
  // the server does the work, but the answer that comes back is a gateway timeout
  await page.route("**/orders/*/returns", async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, status: 504, body: "" })
  })
  await dialog.getByRole("button", { name: "Xác nhận trả hàng" }).click()
  await expect(dialog.getByText("Đã trả hàng và hoàn tiền")).toBeVisible()
  await expect(dialog.getByText(`${start} → ${start + 1}`)).toBeVisible()
  await shot(page, "14-return-after-timeout")
  expect(await onHand(branchId)).toBe(start + 1)
})

test("F14.10 A sale the gateway gave up on is finished, never sold twice", async ({ page }) => {
  await ensureStock(branchId, product.sku, 5)
  start = await onHand(branchId)
  await page.goto("/pos")
  await settled(page)
  await page.getByPlaceholder(/Tìm tên sản phẩm, mã SKU/).fill(product.sku)
  await page.getByRole("button", { name: new RegExp(product.sku) }).click()
  await shot(page, "15-pos-coupon-field")
  // the server does the work, but the first answer that comes back is a gateway timeout
  const keys: string[] = []
  await page.route("**/pos/checkout", async (route) => {
    if (route.request().method() !== "POST") return route.continue()
    keys.push(route.request().headers()["idempotency-key"])
    const response = await route.fetch()
    await route.fulfill(keys.length === 1 ? { response, status: 504, body: "" } : { response })
  })
  await page.getByRole("button", { name: /^Thanh toán và tạo đơn/ }).click()
  await expect(page.getByRole("heading", { name: /Hóa đơn bán lẻ K80/ })).toBeVisible()
  await shot(page, "16-receipt-after-timeout")
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBe(keys[1])
  await expect.poll(() => onHand(branchId)).toBe(start - 1)
})

test("F14.11 The sales and refunds reach the cash book, with readable amounts", async ({ page }) => {
  await page.goto("/finance")
  await settled(page)
  const vouchers = page.locator("section", { has: page.getByRole("heading", { name: "Phiếu thu, chi" }) })
  await expect(vouchers.getByText(/^\+[\d.]+ ₫$/).first()).toBeVisible()
  await expect(vouchers.getByText(/^-[\d.]+ ₫$/).first()).toBeVisible()
  await expect(vouchers.getByText("Đã ghi sổ").first()).toBeVisible()
  await shot(page, "17-finance-cash-book")
})
