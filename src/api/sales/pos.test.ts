import { AxiosError, type AxiosResponse } from "axios"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const get = vi.fn()
const post = vi.fn()
vi.mock("@/api/axios", () => ({ gatewayClient: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }))

import { getActivePosShift, listAvailablePosShifts, posCheckout, salesErrorMessage } from "./orders"

const apiError = (errorCode: string, message = "server message") => ({ response: { status: 409, data: { errorCode, message } } })

beforeEach(() => {
  get.mockReset()
  post.mockReset()
})

describe("POS API calls", () => {
  it("treats 'no open shift' as an answer, not a failure", async () => {
    get.mockRejectedValue(apiError("SHIFT_NOT_OPEN"))
    await expect(getActivePosShift("b1")).resolves.toBeNull()
  })

  it("still throws every other failure of the active shift call", async () => {
    get.mockRejectedValue(apiError("FORBIDDEN"))
    await expect(getActivePosShift("b1")).rejects.toMatchObject({ response: { data: { errorCode: "FORBIDDEN" } } })
  })

  it("lists the open shifts of a branch", async () => {
    get.mockResolvedValue({ data: { data: [{ id: "s1", code: "CA-1", register: { id: null, code: "Q01" } }] } })
    await expect(listAvailablePosShifts("b1")).resolves.toHaveLength(1)
    expect(get).toHaveBeenCalledWith("/sales/api/v1/pos/shifts/available", { params: { branchId: "b1" } })
  })

  it("sells through /pos/checkout with an idempotency key", async () => {
    post.mockResolvedValue({ data: { orderCode: "HD-1", paymentStatus: "PAID" } })
    const input = {
      branchId: "b1",
      shiftId: "s1",
      lines: [{ variantId: "v1", qty: 2 }],
      paymentMethod: "CASH" as const,
      tenderedCash: 300000
    }
    await expect(posCheckout(input)).resolves.toMatchObject({ orderCode: "HD-1" })
    const [url, body, config] = post.mock.calls[0]
    expect(url).toBe("/sales/api/v1/pos/checkout")
    expect(body).toEqual(input)
    expect(config.headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/)
  })

  it("uses a new idempotency key for each sale", async () => {
    post.mockResolvedValue({ data: {} })
    const input = { branchId: "b", shiftId: "s", lines: [{ variantId: "v", qty: 1 }], paymentMethod: "CARD" as const }
    await posCheckout(input)
    await posCheckout(input)
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).not.toBe(post.mock.calls[1][2].headers["Idempotency-Key"])
  })
})

describe("a sale whose answer never came", () => {
  const input = { branchId: "b", shiftId: "s", lines: [{ variantId: "v", qty: 1 }], paymentMethod: "CASH" as const }
  const timeout = () => new AxiosError("504", "504", undefined, undefined, { status: 504, data: "" } as AxiosResponse)
  const keys = () => post.mock.calls.map((call) => (call[2] as { headers: Record<string, string> }).headers["Idempotency-Key"])

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it("asks again with the same key and returns the sale", async () => {
    post.mockRejectedValueOnce(timeout()).mockResolvedValue({ data: { orderCode: "HD-1" } })
    const sale = posCheckout(input)
    await vi.runAllTimersAsync()
    await expect(sale).resolves.toMatchObject({ orderCode: "HD-1" })
    expect(post).toHaveBeenCalledTimes(2)
    expect(new Set(keys()).size).toBe(1)
  })

  it("keeps the key when the cashier presses pay again for the same cart, and not for the next sale", async () => {
    post.mockRejectedValue(timeout())
    const failed = expect(posCheckout(input)).rejects.toMatchObject({ response: { status: 504 } })
    await vi.runAllTimersAsync()
    await failed
    post.mockResolvedValue({ data: { orderCode: "HD-1" } })
    await posCheckout(input)
    expect(new Set(keys()).size).toBe(1)
    await posCheckout(input)
    expect(new Set(keys()).size).toBe(2)
  })

  it("does not repeat a sale the server refused", async () => {
    post.mockRejectedValue(apiError("INSUFFICIENT_STOCK"))
    await expect(posCheckout(input)).rejects.toMatchObject({ response: { status: 409 } })
    expect(post).toHaveBeenCalledTimes(1)
  })
})

describe("sales error messages", () => {
  it("says what to do for the shift and stock codes, in Vietnamese", () => {
    expect(salesErrorMessage(apiError("SHIFT_REQUIRED"), "x")).toMatch(/mở ca/)
    expect(salesErrorMessage(apiError("INSUFFICIENT_STOCK"), "x")).toMatch(/tồn khả dụng/)
    expect(salesErrorMessage(apiError("COUPON_INVALID"), "x")).toMatch(/Mã giảm giá/)
    expect(salesErrorMessage(apiError("VARIANCE_REASON_REQUIRED"), "x")).toMatch(/lý do/)
  })
  it("falls back to the server's message, then to the given text", () => {
    expect(salesErrorMessage(apiError("SOMETHING_NEW", "Server says no"), "fallback")).toBe("Server says no")
    expect(salesErrorMessage(new Error("boom"), "fallback")).toBe("fallback")
  })
})
