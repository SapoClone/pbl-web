import { useEffect, useMemo, useState, type FormEvent } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { isAxiosError } from "axios"
import { CheckCircle2, Clock3, Minus, Package, Plus, RotateCcw, X } from "lucide-react"
import { apiErrorCode } from "@/api/error-code"
import { listStockLevels } from "@/api/inventory/stock"
import { createOrderReturn, getOrder, type OrderApi } from "@/api/sales/orders"
import {
  getOrderReturn,
  listOrderReturnDetails,
  type OrderReturnApi
} from "@/api/sales/returns"
import { Button } from "@/components/ui/button"
import { lineRefund, refundableMoney, returnableLines } from "./returnMath"

export type ReturnOrder = {
  id: string
  orderUuid?: string
  branchId?: string
  externalOrderCode?: string | null
  channel: string
  customer: string
  items?: Array<{
    id?: string
    sku: string
    name: string
    quantity: number
    unitPrice: number
    lineTotal: number
    imageUrl?: string
  }>
}

type RefundMethod = "cash" | "transfer" | "card" | "e_wallet"
type StockBySku = Record<string, number>

const METHOD_LABEL: Record<RefundMethod, string> = {
  cash: "Tiền mặt tại quầy",
  transfer: "Chuyển khoản ngân hàng",
  card: "Hoàn về thẻ",
  e_wallet: "Ví điện tử"
}
const REASONS = ["Sản phẩm lỗi", "Không vừa kích cỡ", "Giao sai sản phẩm", "Khách đổi ý"]

const money = (value: number) => `${value.toLocaleString("vi-VN")} ₫`

export const returnErrorMessage = (
  error: unknown,
  fallback = "Không thể tạo phiếu trả hàng. Vui lòng thử lại."
) => {
  if (apiErrorCode(error) === "SHIFT_REQUIRED") {
    return "Cần có ca thu ngân đang mở để hoàn tiền mặt. Hãy mở ca bán hàng trước."
  }
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof message === "string" && message ? message : fallback
}

const gotNoAnswer = (error: unknown) => {
  if (!isAxiosError(error)) return false
  return !error.response || error.response.status >= 502
}

/**
 * The gateway stops waiting after 15 seconds but the server finishes the return. Finds the return that is not in
 * `known` and follows it until it is settled (at most 30 seconds); undefined when none was made.
 */
const followReturn = async (orderId: string, known: OrderReturnApi[], refundExpected: boolean) => {
  let found: OrderReturnApi | undefined
  for (let attempt = 0; attempt < 15; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 2000))
    found = (await listOrderReturnDetails(orderId)).find((ret) => !known.some((old) => old.id === ret.id))
    if (!found || found.status === "REQUESTED") break
    if (refundExpected ? found.refundRequests.length > 0 : found.status === "COMPLETED") break
  }
  return found
}

export function OrderReturnModal({
  order,
  isDemo,
  onClose,
  onSuccess
}: {
  order: ReturnOrder
  isDemo: boolean
  onClose: () => void
  /** The return was saved; the dialog stays open to show the result */
  onSuccess: (summary: string) => Promise<void>
}) {
  const queryClient = useQueryClient()
  const orderUuid = order.orderUuid ?? ""
  const live = !isDemo && Boolean(orderUuid)
  const detailQuery = useQuery({
    queryKey: ["order-return-source", orderUuid],
    queryFn: async () => {
      const [detail, returns] = await Promise.all([getOrder(orderUuid), listOrderReturnDetails(orderUuid)])
      return { detail, returns }
    },
    enabled: live,
    gcTime: 0
  })
  const liveDetail = detailQuery.data?.detail
  const detail = useMemo(
    () => (live ? liveDetail : ({ items: order.items?.map((item) => ({ ...item, id: item.id ?? item.sku })) } as OrderApi)),
    [live, liveDetail, order.items]
  )
  const returns = useMemo(() => detailQuery.data?.returns ?? [], [detailQuery.data?.returns])
  const lines = useMemo(() => returnableLines(detail, returns), [detail, returns])
  const variantIds = lines.flatMap((line) => (line.variantId ? [line.variantId] : []))

  const readStock = async (): Promise<StockBySku> => {
    const page = await listStockLevels(order.branchId, { variantIds: variantIds.join(",") })
    return Object.fromEntries(page.data.flatMap((row) => (row.sku ? [[row.sku, row.onHand]] : [])))
  }
  // the stock is information only: a member who may not see it can still take goods back
  const stockQuery = useQuery({
    queryKey: ["order-return-stock", orderUuid],
    queryFn: readStock,
    enabled: live && Boolean(order.branchId) && variantIds.length > 0,
    gcTime: 0
  })

  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [restock, setRestock] = useState(true)
  const [method, setMethod] = useState<RefundMethod>(
    order.channel === "Tại cửa hàng" ? "cash" : "transfer"
  )
  const [reason, setReason] = useState(REASONS[0])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<{ ret: OrderReturnApi; before: StockBySku; after: StockBySku } | null>(null)

  // one unit left in the whole order: there is nothing to choose
  const onlyLine =
    lines.reduce((sum, line) => sum + line.returnable, 0) === 1
      ? lines.find((line) => line.returnable === 1)?.id
      : undefined
  useEffect(() => {
    if (onlyLine) setQuantities({ [onlyLine]: 1 })
  }, [onlyLine])

  const quantityOf = (id: string) => quantities[id] ?? 0
  const selected = lines.filter((line) => quantityOf(line.id) > 0)
  const goodsValue = selected.reduce((sum, line) => sum + lineRefund(line, quantityOf(line.id)), 0)
  const refundTotal = Math.min(goodsValue, live ? refundableMoney(detail, returns) : goodsValue)

  const setQuantity = (id: string, value: number, max: number) =>
    setQuantities((prev) => ({ ...prev, [id]: Math.min(max, Math.max(0, Math.floor(value) || 0)) }))

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    setPending(true)
    try {
      if (!live) {
        await onSuccess(`Đã tạo phiếu trả hàng cho đơn ${order.externalOrderCode || order.id}.`)
        onClose()
        return
      }
      let created: { id: string }
      try {
        created = (await createOrderReturn(orderUuid, {
          items: selected.map((line) => ({ orderItemId: line.id, quantity: quantityOf(line.id) })),
          reason: reason.trim() || undefined,
          restock,
          refund: refundTotal > 0 ? { method, amount: refundTotal } : undefined
        })) as { id: string }
      } catch (failure) {
        const made = gotNoAnswer(failure) ? await followReturn(orderUuid, returns, refundTotal > 0) : undefined
        if (!made) throw failure
        created = made
      }
      const [ret, after] = await Promise.all([
        getOrderReturn(created.id),
        readStock().catch((): StockBySku => ({}))
      ])
      setResult({ ret, before: stockQuery.data ?? {}, after })
      void queryClient.invalidateQueries({ queryKey: ["order-returns"] })
      await onSuccess(
        ret.status === "REQUESTED"
          ? `Đã tạo phiếu trả ${ret.code}, đang chờ quản lý duyệt.`
          : `Đã tạo phiếu trả ${ret.code} cho đơn ${order.externalOrderCode || order.id}.`
      )
    } catch (failure) {
      setError(returnErrorMessage(failure))
    } finally {
      setPending(false)
    }
  }

  return (
    <div
      className="backdrop-blur-xs fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-title"
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 id="return-title" className="text-lg font-bold text-slate-900">
              Trả hàng & hoàn tiền
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Đơn {order.externalOrderCode || order.id} · {order.customer} · {order.channel}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-slate-400 hover:text-slate-700">
            <X size={19} />
          </button>
        </header>

        {result ? (
          <ReturnResult result={result} onClose={onClose} />
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {live && detailQuery.isLoading && (
                <p role="status" className="py-8 text-center text-sm text-slate-500">Đang tải đơn hàng…</p>
              )}
              {live && detailQuery.isError && (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  Không tải được thông tin đơn hàng.
                </p>
              )}
              <ul className="space-y-2.5">
                {lines.map((line) => {
                  const image = order.items?.find((item) => item.sku === line.sku)?.imageUrl
                  const quantity = quantityOf(line.id)
                  const onHand = stockQuery.data?.[line.sku]
                  return (
                    <li
                      key={line.id}
                      className={`flex items-center gap-4 rounded-xl border p-3 ${
                        quantity > 0 ? "border-[#16866f]/50 bg-[#f2fbf6]" : "border-slate-200"
                      } ${line.returnable === 0 ? "opacity-60" : ""}`}
                    >
                      {image ? (
                        <img src={image} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover" />
                      ) : (
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                          <Package size={20} />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">{line.name}</p>
                        {line.variantName && line.variantName !== line.name && (
                          <p className="text-xs text-slate-600">{line.variantName}</p>
                        )}
                        <p className="mt-0.5 text-xs text-slate-500">
                          SKU {line.sku} · {money(line.unitPrice)}
                        </p>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                          <span>Đã mua {line.quantity}</span>
                          {line.returned > 0 && <span className="text-amber-700">Đã trả {line.returned}</span>}
                          {onHand !== undefined && <span>Tồn hiện tại {onHand}</span>}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center rounded-lg border border-slate-200 bg-white">
                        <button
                          type="button"
                          aria-label={`Giảm số lượng trả ${line.sku}`}
                          disabled={quantity === 0}
                          onClick={() => setQuantity(line.id, quantity - 1, line.returnable)}
                          className="flex h-9 w-9 items-center justify-center text-slate-600 disabled:text-slate-300"
                        >
                          <Minus size={14} />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={line.returnable}
                          aria-label={`Số lượng trả ${line.sku}`}
                          disabled={line.returnable === 0}
                          value={quantity}
                          onChange={(event) => setQuantity(line.id, Number(event.target.value), line.returnable)}
                          className="h-9 w-10 text-center text-sm font-semibold tabular-nums text-slate-800 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          aria-label={`Tăng số lượng trả ${line.sku}`}
                          disabled={quantity >= line.returnable}
                          onClick={() => setQuantity(line.id, quantity + 1, line.returnable)}
                          className="flex h-9 w-9 items-center justify-center text-slate-600 disabled:text-slate-300"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-slate-600">
                  Lý do trả hàng
                  <input
                    list="return-reasons"
                    value={reason}
                    maxLength={255}
                    onChange={(event) => setReason(event.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 outline-none focus:border-[#16866f]"
                  />
                  <datalist id="return-reasons">
                    {REASONS.map((item) => <option key={item} value={item} />)}
                  </datalist>
                </label>
                <label className="text-xs font-medium text-slate-600">
                  Phương thức hoàn tiền
                  <select
                    value={method}
                    onChange={(event) => setMethod(event.target.value as RefundMethod)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-[#16866f]"
                  >
                    {Object.entries(METHOD_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={restock}
                  onChange={(event) => setRestock(event.target.checked)}
                  className="h-4 w-4 rounded accent-[#16866f]"
                />
                Nhập lại vào kho đã bán (bỏ chọn nếu hàng hỏng)
              </label>
            </div>

            <footer className="border-t border-slate-100 px-6 py-4">
              {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  Tiền hoàn cho khách{" "}
                  <b data-testid="return-refund-total" className="ml-1 text-lg tabular-nums text-[#163d36]">
                    {money(refundTotal)}
                  </b>
                </p>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={onClose}>Hủy</Button>
                  <Button
                    type="submit"
                    disabled={pending || selected.length === 0}
                    className="gap-1.5 bg-[#16866f] text-white hover:bg-[#0f705d]"
                  >
                    <RotateCcw size={14} /> {pending ? "Đang xử lý…" : "Xác nhận trả hàng"}
                  </Button>
                </div>
              </div>
            </footer>
          </>
        )}
      </form>
    </div>
  )
}

function ReturnResult({
  result: { ret, before, after },
  onClose
}: {
  result: { ret: OrderReturnApi; before: StockBySku; after: StockBySku }
  onClose: () => void
}) {
  const waiting = ret.status === "REQUESTED"
  const refunded = ret.refundRequests.length > 0
  const settled = refunded && ret.refundRequests.every((r) => r.status === "CONFIRMED")
  const title = waiting
    ? "Phiếu trả đang chờ quản lý duyệt"
    : settled
      ? "Đã trả hàng và hoàn tiền"
      : refunded
        ? "Đã trả hàng, tiền hoàn đang chờ xác nhận"
        : "Đã trả hàng"
  return (
    <>
      <div role="status" aria-label="Kết quả trả hàng" className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div className={`flex items-center gap-3 rounded-xl p-4 ${waiting ? "bg-amber-50 text-amber-800" : "bg-[#e6f5ee] text-[#147853]"}`}>
          {waiting ? <Clock3 size={22} /> : <CheckCircle2 size={22} />}
          <div>
            <p className="font-semibold">{title}</p>
            {waiting && (
              <p className="mt-0.5 text-sm">
                Chưa nhập lại kho, chưa hoàn tiền. Quản lý mở chi tiết đơn để duyệt.
              </p>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Mã phiếu trả</dt>
            <dd className="font-semibold text-slate-800">{ret.code}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{waiting ? "Tiền sẽ hoàn" : "Tiền hoàn"}</dt>
            <dd className="font-semibold tabular-nums text-slate-800">
              {money(refunded ? ret.refundRequests.reduce((sum, r) => sum + r.amount, 0) : waiting ? ret.totalRefundAmount : 0)}
            </dd>
          </div>
        </dl>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-2 font-medium">Sản phẩm</th>
              <th className="py-2 text-right font-medium">SL trả</th>
              {ret.inventoryReceiptId && <th className="py-2 text-right font-medium">Tồn kho</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 border-t border-slate-100">
            {ret.items.map((item) => (
              <tr key={item.orderItemId}>
                <td className="py-2.5">
                  <p className="font-medium text-slate-800">{item.productName}</p>
                  <p className="text-xs text-slate-500">SKU {item.skuCode}</p>
                </td>
                <td className="py-2.5 text-right tabular-nums">{Number(item.returnQty)}</td>
                {ret.inventoryReceiptId && (
                  <td className="py-2.5 text-right font-semibold tabular-nums text-[#147853]">
                    {before[item.skuCode] !== undefined && after[item.skuCode] !== undefined
                      ? `${before[item.skuCode]} → ${after[item.skuCode]}`
                      : "Đã nhập lại"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!waiting && !ret.inventoryReceiptId && (
          <p className="text-sm text-slate-600">Hàng không được nhập lại kho.</p>
        )}
      </div>
      <footer className="flex justify-end border-t border-slate-100 px-6 py-4">
        <Button type="button" onClick={onClose} className="bg-[#16866f] text-white hover:bg-[#0f705d]">
          Xong
        </Button>
      </footer>
    </>
  )
}
