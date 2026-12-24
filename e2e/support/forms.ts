import type { Locator } from "@playwright/test"
import { expect } from "./fixtures"

type Line = { product: { name: string; sku: string }; qty: number; cost?: number }

/** Receipts and purchase orders share one product picker: search, choose, then fill the row of the SKU. */
export async function pickVariants(form: Locator, lines: Line[], costLabel: "Giá vốn" | "Đơn giá") {
  for (const { product, qty, cost = 0 } of lines) {
    await form.getByRole("combobox", { name: "Tìm sản phẩm" }).fill(product.sku)
    await form.getByRole("option", { name: new RegExp(product.sku) }).click()
    await form.getByRole("spinbutton", { name: `Số lượng ${product.sku}` }).fill(String(qty))
    await form.getByRole("spinbutton", { name: `${costLabel} ${product.sku}` }).fill(String(cost))
  }
}

/** Issues, transfers and stocktakes keep one searchable product field per line. */
export async function pickLine(form: Locator, index: number, product: { name: string; sku: string }) {
  const field = form.getByRole("combobox", { name: `Sản phẩm #${index}` })
  await field.fill(product.sku)
  await form.getByRole("option", { name: new RegExp(product.sku) }).click()
  await expect(field).toHaveValue(new RegExp(product.sku))
}
