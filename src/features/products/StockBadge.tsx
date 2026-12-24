import type { ProductStock, StockState } from "./productStock"

const STYLE: Record<StockState, string> = {
  out: "bg-[#ffe8e5] text-[#b23b32]",
  low: "bg-[#fff4df] text-[#8a5605]",
  ok: "bg-[#e6f5ee] text-[#147853]"
}
const LABEL: Record<StockState, string> = { out: "Hết hàng", low: "Sắp hết", ok: "Còn hàng" }

export function StockBadge({ stock }: { stock: { level: StockState } & Partial<ProductStock> }) {
  const partlyOut = stock.level === "low" && (stock.outCount ?? 0) > 0
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STYLE[stock.level]}`}>
      {partlyOut ? `Hết ${stock.outCount}/${stock.variantCount} biến thể` : LABEL[stock.level]}
    </span>
  )
}
