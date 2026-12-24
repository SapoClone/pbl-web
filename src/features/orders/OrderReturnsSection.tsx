import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  listOrderReturnDetails,
  rejectOrderReturn,
  settleOrderReturn,
  type OrderReturnApi,
  type OrderReturnStatus
} from "@/api/sales/returns"
import { Button } from "@/components/ui/button"
import { returnErrorMessage } from "./OrderReturnModal"

const STATUS: Record<OrderReturnStatus, { label: string; tone: string }> = {
  REQUESTED: { label: "Chờ duyệt", tone: "bg-amber-50 text-amber-800" },
  APPROVED: { label: "Đã duyệt", tone: "bg-sky-50 text-sky-700" },
  RECEIVED: { label: "Đã nhận hàng", tone: "bg-sky-50 text-sky-700" },
  REFUND_REQUESTED: { label: "Chờ hoàn tiền", tone: "bg-amber-50 text-amber-800" },
  COMPLETED: { label: "Hoàn tất", tone: "bg-[#e6f5ee] text-[#147853]" },
  REJECTED: { label: "Đã từ chối", tone: "bg-slate-100 text-slate-600" }
}

const money = (value: number) => `${value.toLocaleString("vi-VN")} ₫`

/** The returns of an order, and the manager's decision on the ones a cashier could only request */
export function OrderReturnsSection({
  orderId,
  onChanged
}: {
  orderId: string
  onChanged: () => Promise<void>
}) {
  const query = useQuery({
    queryKey: ["order-returns", orderId],
    queryFn: () => listOrderReturnDetails(orderId)
  })
  if (query.isError)
    return <p className="mt-4 text-sm text-red-600">Không tải được phiếu trả hàng của đơn.</p>
  if (!query.data?.length) return null
  return (
    <section className="mt-4 rounded-xl border border-slate-200 p-3">
      <h3 className="text-sm font-semibold text-slate-800">Phiếu trả hàng ({query.data.length})</h3>
      <ul className="mt-2 divide-y divide-slate-100">
        {query.data.map((ret) => (
          <ReturnRow key={ret.id} ret={ret} onChanged={onChanged} />
        ))}
      </ul>
    </section>
  )
}

function ReturnRow({ ret, onChanged }: { ret: OrderReturnApi; onChanged: () => Promise<void> }) {
  const client = useQueryClient()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState("")
  const decide = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    // a step may have gone through before the failing one: always read the return again
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: ["order-returns"] })
      await onChanged()
    }
  })
  const refunded = ret.refundRequests.reduce((sum, r) => sum + r.amount, 0)
  const refundPending = ret.refundRequests.some((r) => r.status === "PENDING")
  const waiting = ret.status === "REQUESTED"
  // approved, but the restock or the refund never happened (a timeout on the way): it can be finished
  const stopped = ret.status === "APPROVED" && ret.refundRequests.length === 0
  const verb = waiting ? "Duyệt" : "Hoàn tất"
  const status = STATUS[ret.status] ?? { label: ret.status, tone: "bg-slate-100 text-slate-600" }
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <b className="text-slate-800">{ret.code}</b>
          <span className="ml-2 text-xs text-slate-500">{new Date(ret.createdAt).toLocaleString("vi-VN")}</span>
        </p>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.tone}`}>{status.label}</span>
      </div>
      {ret.items.map((item) => (
        <p key={item.orderItemId} className="mt-1 text-slate-600">
          {item.productName} · SKU {item.skuCode} · trả {Number(item.returnQty)}
        </p>
      ))}
      {ret.note && <p className="mt-1 text-xs text-slate-500">Lý do: {ret.note}</p>}
      <p className="mt-1 text-xs text-slate-600">
        {ret.inventoryReceiptId ? "Đã nhập lại kho" : "Chưa nhập lại kho"}
        {" · "}
        {refunded > 0
          ? `${refundPending ? "Chờ xác nhận hoàn" : "Đã hoàn"} ${money(refunded)}`
          : `Chưa hoàn tiền (${money(ret.totalRefundAmount)})`}
      </p>

      {(waiting || stopped) && !rejecting && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            disabled={decide.isPending}
            onClick={() => decide.mutate(() => settleOrderReturn(ret, "CASH"))}
            className="bg-[#16866f] text-white hover:bg-[#0f705d]"
          >
            {verb}, hoàn tiền mặt
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={decide.isPending}
            onClick={() => decide.mutate(() => settleOrderReturn(ret, "BANK_TRANSFER"))}
          >
            {verb}, chuyển khoản
          </Button>
          {waiting && (
            <Button type="button" size="sm" variant="outline" onClick={() => setRejecting(true)} className="text-red-600">
              Từ chối
            </Button>
          )}
        </div>
      )}
      {waiting && rejecting && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="flex-1 text-xs text-slate-600">
            Lý do từ chối
            <input
              value={reason}
              maxLength={255}
              onChange={(event) => setReason(event.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-[#16866f]"
            />
          </label>
          <Button type="button" size="sm" variant="outline" onClick={() => setRejecting(false)}>Quay lại</Button>
          <Button
            type="button"
            size="sm"
            disabled={!reason.trim() || decide.isPending}
            onClick={() => decide.mutate(() => rejectOrderReturn(ret.id, reason.trim()))}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            Xác nhận từ chối
          </Button>
        </div>
      )}
      {decide.isError && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {returnErrorMessage(decide.error, "Không xử lý được phiếu trả. Vui lòng thử lại.")}
        </p>
      )}
    </li>
  )
}
