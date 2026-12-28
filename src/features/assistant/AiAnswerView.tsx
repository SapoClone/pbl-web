import { Lightbulb } from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts"
import type { AiAnswer, AiBlock, AiColumn } from "@/api/insight/ai"

const SERIES = ["#16866f", "#d97706", "#2563eb"]
const MAX_BARS = 12

const formatDay = (value: string) => {
  const [, year, month, day] = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value) ?? []
  if (!year) return value
  return day ? `${day}/${month}/${year}` : `${month}/${year}`
}
const formatCell = (value: unknown, format: AiColumn["format"]) => {
  if (value === null || value === undefined) return "—"
  if (format === "text") return formatDay(String(value))
  const number = Number(value)
  if (format === "money") return `${Math.round(number).toLocaleString("vi-VN")}đ`
  if (format === "percent") return `${number.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`
  return number.toLocaleString("vi-VN")
}
const formatAxis = (value: number) =>
  value.toLocaleString("vi-VN", { notation: "compact", maximumFractionDigits: 1 })

function AnswerTable({ block }: { block: AiBlock }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={block.title} className="w-full text-left text-sm">
        <thead className="bg-[#fbfcfc] text-xs text-slate-500">
          <tr>
            {block.columns.map((column) => (
              <th key={column.key} className={`whitespace-nowrap px-3 py-2 font-semibold ${column.format === "text" ? "" : "text-right"}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {block.rows.map((row, index) => (
            <tr key={index}>
              {block.columns.map((column) => (
                <td
                  key={column.key}
                  className={`px-3 py-2 ${column.format === "text" ? "min-w-[120px] font-medium text-[#163d36]" : "whitespace-nowrap text-right tabular-nums text-slate-700"}`}
                >
                  {formatCell(row[column.key], column.format)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AnswerChart({ block }: { block: AiBlock }) {
  const [label, first] = block.columns
  // one axis: only the columns in the unit of the first one
  const series = block.columns.slice(1).filter((column) => column.format === first.format).slice(0, SERIES.length)
  const rows = block.type === "bar" ? block.rows.slice(0, MAX_BARS) : block.rows
  const tooltip = (
    <Tooltip
      formatter={(value: unknown, name: unknown) => [formatCell(value, first.format), String(name)]}
      labelFormatter={(value: unknown) => formatDay(String(value))}
    />
  )
  return (
    <>
      {series.length > 1 ? (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          {series.map((column, index) => (
            <li key={column.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: SERIES[index] }} /> {column.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="w-full" style={{ height: block.type === "bar" ? rows.length * (series.length * 18 + 22) + 8 : 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          {block.type === "bar" ? (
            <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 96, left: 0, bottom: 4 }}>
              <CartesianGrid horizontal={false} stroke="#f1f5f9" />
              <XAxis type="number" hide />
              <YAxis
                type="category" dataKey={label.key} width={130} axisLine={false} tickLine={false} interval={0}
                tick={{ fontSize: 12, fill: "#475569" }} tickFormatter={formatDay}
              />
              {tooltip}
              {series.map((column, index) => (
                <Bar key={column.key} dataKey={column.key} name={column.label} fill={SERIES[index]} barSize={16} minPointSize={1} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  <LabelList
                    dataKey={column.key} position="right"
                    formatter={(value: unknown) => formatCell(value, column.format)}
                    style={{ fontSize: 12, fontWeight: 600, fill: "#163d36" }}
                  />
                </Bar>
              ))}
            </BarChart>
          ) : (
            <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey={label.key} tickFormatter={(value: string) => formatDay(value).replace(/^(\d{2}\/\d{2})\/\d{4}$/, "$1")} tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={formatAxis} width={64} tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
              {tooltip}
              {series.map((column, index) => (
                <Line key={column.key} dataKey={column.key} name={column.label} stroke={SERIES[index]} strokeWidth={2} dot={rows.length < 15} isAnimationActive={false} />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
      {rows.length < block.rows.length ? (
        <p className="text-xs text-slate-500">Biểu đồ hiển thị {rows.length} dòng đầu trong {block.rows.length} dòng.</p>
      ) : null}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-[#16866f]">Xem số liệu</summary>
        <div className="mt-2"><AnswerTable block={block} /></div>
      </details>
    </>
  )
}

export function AiAnswerView({ answer }: { answer: AiAnswer }) {
  const sources = answer.sources.map((source) => {
    const period = source.from && source.to ? `${formatDay(source.from)} – ${formatDay(source.to)}` : "hiện tại"
    return `${source.report} (${period}${source.branch ? `, ${source.branch}` : ""})`
  })
  return (
    <div className="space-y-4 text-sm leading-relaxed text-slate-700">
      <h3 className="text-base font-semibold text-[#163d36]">{answer.title}</h3>
      <p className="whitespace-pre-line">{answer.summary}</p>
      {answer.findings.length ? (
        <ul className="list-disc space-y-1 pl-5">
          {answer.findings.map((finding) => <li key={finding}>{finding}</li>)}
        </ul>
      ) : null}
      {answer.blocks.map((block, index) => (
        <section key={index} className="rounded-xl border border-slate-200 p-4">
          <h4 className="mb-3 text-sm font-semibold text-[#163d36]">{block.title}</h4>
          {block.type === "table" ? <AnswerTable block={block} /> : <AnswerChart block={block} />}
        </section>
      ))}
      {answer.suggestions.length ? (
        <section className="rounded-xl bg-[#f0f8f5] p-4">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[#163d36]"><Lightbulb size={16} /> Nên làm gì tiếp</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {answer.suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}
          </ul>
        </section>
      ) : null}
      {sources.length ? (
        <p className="text-xs text-slate-500">Nguồn: {[...new Set(sources)].join("; ")}. Nội dung do AI viết, hãy kiểm tra lại trước khi quyết định.</p>
      ) : null}
    </div>
  )
}
