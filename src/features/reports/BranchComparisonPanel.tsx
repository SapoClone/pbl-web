import { useState } from "react"
import { Coins, Percent, Store, Trophy } from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis
} from "recharts"
import { KpiStatCard } from "@/components/ui/micro-ux"
import { rankBranches, type BranchMetric, type BranchRow } from "./branchComparison"

const formatMoney = (value: number) =>
  `${Math.round(value).toLocaleString("vi-VN")}đ`
const formatPct = (value: number) =>
  `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`

const METRICS: Array<{
  value: BranchMetric
  label: string
  format: (value: number) => string
}> = [
  { value: "netSalesRevenue", label: "Doanh thu thuần", format: formatMoney },
  { value: "grossProfit", label: "Lợi nhuận gộp", format: formatMoney },
  {
    value: "completedOrderCount",
    label: "Đơn hoàn tất",
    format: (value) => `${value.toLocaleString("vi-VN")} đơn`
  },
  { value: "aov", label: "Giá trị trung bình mỗi đơn", format: formatMoney }
]

export function BranchComparisonPanel({ rows }: { rows: BranchRow[] }) {
  const [metricValue, setMetricValue] = useState<BranchMetric>("netSalesRevenue")
  const metric = METRICS.find((item) => item.value === metricValue)!
  const ranked = rankBranches(rows, metricValue)

  const total = rows.reduce((sum, row) => sum + row.netSalesRevenue, 0)
  const selling = rows.filter((row) => row.netSalesRevenue > 0)
  const leader = rankBranches(selling, "netSalesRevenue")[0]
  const bestMargin = [...selling].sort((a, b) => b.grossMarginPct - a.grossMarginPct)[0]

  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Chưa có chi nhánh nào để so sánh.
      </p>
    )
  }

  return (
    <div className="space-y-6">
      {rows.length === 1 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Bạn chỉ có một chi nhánh trong phạm vi xem, nên chưa có gì để so sánh.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStatCard
          label="Doanh thu toàn chuỗi"
          value={formatMoney(total)}
          hint={`${rows.length} chi nhánh`}
          icon={Coins}
          tone="emerald"
        />
        <KpiStatCard
          label="Doanh thu cao nhất"
          value={leader ? formatMoney(leader.netSalesRevenue) : "—"}
          hint={leader ? `${leader.name} · ${formatPct(leader.sharePct)} toàn chuỗi` : "Chưa có doanh thu trong kỳ"}
          icon={Trophy}
          tone="amber"
        />
        <KpiStatCard
          label="Biên lãi gộp cao nhất"
          value={bestMargin ? formatPct(bestMargin.grossMarginPct) : "—"}
          hint={bestMargin ? `${bestMargin.name}${bestMargin.isProfitProvisional ? " (Tạm tính)" : ""}` : "Chưa có doanh thu trong kỳ"}
          icon={Percent}
          tone="sky"
        />
        <KpiStatCard
          label="Chưa có doanh thu"
          value={`${rows.length - selling.length} chi nhánh`}
          hint="Trong kỳ đã chọn"
          icon={Store}
          tone="rose"
        />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_3px_15px_rgba(20,50,45,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#163d36]">
            So sánh chi nhánh theo {metric.label.toLowerCase()}
          </h2>
          <div role="group" aria-label="Chỉ số so sánh" className="flex flex-wrap gap-2">
            {METRICS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={item.value === metricValue}
                onClick={() => setMetricValue(item.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  item.value === metricValue
                    ? "bg-[#16866f] text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 w-full" style={{ height: ranked.length * 52 + 16 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={ranked}
              layout="vertical"
              margin={{ top: 4, right: 90, left: 0, bottom: 4 }}
            >
              <CartesianGrid horizontal={false} stroke="#f1f5f9" />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="name"
                width={130}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: "#475569" }}
              />
              <Bar dataKey={metricValue} fill="#16866f" barSize={22} isAnimationActive={false} minPointSize={1} radius={[0, 4, 4, 0]}>
                <LabelList
                  dataKey={metricValue}
                  position="right"
                  formatter={(value: unknown) => metric.format(Number(value))}
                  style={{ fontSize: 12, fontWeight: 600, fill: "#163d36" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_3px_15px_rgba(20,50,45,0.04)]">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-[#163d36]">Xếp hạng chi nhánh</h3>
        </div>
        <div className="overflow-x-auto">
          <table aria-label="Xếp hạng chi nhánh" className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-[#fbfcfc] text-[10px] uppercase tracking-[0.12em] text-slate-400">
              <tr>
                <th className="px-5 py-3 font-semibold">Hạng</th>
                <th className="px-5 py-3 font-semibold">Chi nhánh</th>
                <th className="px-5 py-3 text-right font-semibold">Doanh thu thuần</th>
                <th className="px-5 py-3 text-right font-semibold">Tỷ trọng</th>
                <th className="px-5 py-3 text-right font-semibold">Lợi nhuận gộp</th>
                <th className="px-5 py-3 text-right font-semibold">Biên lãi gộp</th>
                <th className="px-5 py-3 text-right font-semibold">Đơn hoàn tất</th>
                <th className="px-5 py-3 text-right font-semibold">TB mỗi đơn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ranked.map((row, index) => (
                <tr key={row.branchId} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3.5 font-bold tabular-nums text-slate-500">{index + 1}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#163d36]">{row.name}</td>
                  <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[#163d36]">
                    {formatMoney(row.netSalesRevenue)}
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums text-slate-600">
                    {formatPct(row.sharePct)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[#147853]">
                    {formatMoney(row.grossProfit)}
                    {row.isProfitProvisional ? (
                      <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Tạm tính
                      </span>
                    ) : null}
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums text-slate-700">
                    {row.netSalesRevenue > 0 ? formatPct(row.grossMarginPct) : "—"}
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums text-slate-700">
                    {row.completedOrderCount.toLocaleString("vi-VN")}
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums text-slate-700">
                    {row.completedOrderCount > 0 ? formatMoney(row.aov) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
