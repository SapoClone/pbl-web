import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  createInsightExportJob, downloadInsightExportJob, exportInsightReport,
  getBranchComparisonReport, getBranchRankingReport, getGrossProfitByBranchReport,
  getGrossProfitByProductReport, getInsightDashboardChannelBreakdown,
  getInsightDashboardOverview, getInsightDashboardTopProducts, getInventoryReport,
  getLowStockReport, getSalesByBranchReport, getSalesByCustomerGroupReport,
  getSalesByEmployeeReport, getSalesReport, getSalesSummaryByBranch,
  getSalesSummaryByChannel, getSalesSummaryHourly, getSalesSummaryTopProducts,
  listInsightExportJobs
} from "@/api/insight/reports"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

const reports = [
  ["overview", "Tổng quan dashboard"], ["top", "Sản phẩm bán chạy"], ["channelBreakdown", "Cơ cấu kênh bán"],
  ["sales", "Doanh thu tổng hợp"], ["branch", "Doanh thu theo chi nhánh"], ["employee", "Doanh thu theo nhân viên"],
  ["group", "Doanh thu theo nhóm khách"], ["inventory", "Tổng quan tồn kho"], ["lowStock", "Tồn kho thấp"],
  ["profitProduct", "Lợi nhuận theo sản phẩm"], ["profitBranch", "Lợi nhuận theo chi nhánh"],
  ["branchCompare", "So sánh chi nhánh"], ["branchRank", "Xếp hạng chi nhánh"], ["hourly", "Doanh thu theo giờ"],
  ["summaryChannel", "Tổng hợp theo kênh"], ["summaryTop", "Top sản phẩm (tổng hợp)"], ["summaryBranch", "Tổng hợp theo chi nhánh"]
] as const
type ReportId = typeof reports[number][0]
const callReport = (id: ReportId, params: Record<string, unknown>) => {
  switch (id) {
    case "overview": return getInsightDashboardOverview(params)
    case "top": return getInsightDashboardTopProducts(params)
    case "channelBreakdown": return getInsightDashboardChannelBreakdown(params)
    case "sales": return getSalesReport(params)
    case "branch": return getSalesByBranchReport(params)
    case "employee": return getSalesByEmployeeReport(params)
    case "group": return getSalesByCustomerGroupReport(params)
    case "inventory": return getInventoryReport(params)
    case "lowStock": return getLowStockReport(params)
    case "profitProduct": return getGrossProfitByProductReport(params)
    case "profitBranch": return getGrossProfitByBranchReport(params)
    case "branchCompare": return getBranchComparisonReport(params)
    case "branchRank": return getBranchRankingReport(params)
    case "hourly": return getSalesSummaryHourly(params)
    case "summaryChannel": return getSalesSummaryByChannel(params)
    case "summaryTop": return getSalesSummaryTopProducts(params)
    case "summaryBranch": return getSalesSummaryByBranch(params)
  }
}
const moneyDate = () => new Date().toISOString().slice(0, 10)

export function AdvancedReportsPanel() {
  const isDemo = Boolean(useStoreAuth((state) => state.tokens?.isDemo))
  const queryClient = useQueryClient()
  const [report, setReport] = useState<ReportId>("overview")
  const [from, setFrom] = useState(moneyDate)
  const [to, setTo] = useState(moneyDate)
  const [applied, setApplied] = useState({ from: moneyDate(), to: moneyDate() })
  const [exportError, setExportError] = useState("")
  const result = useQuery({ queryKey: ["advanced-insight-report", report, applied], queryFn: () => callReport(report, applied), enabled: !isDemo })
  const jobs = useQuery({ queryKey: ["insight-export-jobs"], queryFn: () => listInsightExportJobs({ limit: 10 }), enabled: !isDemo })
  const createJob = useMutation({ mutationFn: () => createInsightExportJob({ reportType: report, ...applied }), onSuccess: () => queryClient.invalidateQueries({ queryKey: ["insight-export-jobs"] }) })
  const downloadReport = async () => {
    setExportError("")
    try { const blob = await exportInsightReport({ report, ...applied }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${report}-${applied.from}.csv`; link.click(); URL.revokeObjectURL(url) }
    catch (error) { setExportError(error instanceof Error ? error.message : "Không xuất được báo cáo") }
  }
  const downloadJob = async (id: string) => {
    try { const blob = await downloadInsightExportJob(id); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `bao-cao-${id}.csv`; link.click(); URL.revokeObjectURL(url) }
    catch (error) { setExportError(error instanceof Error ? error.message : "Chưa tải được tệp xuất") }
  }
  return <div className="space-y-5">
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-56 flex-1 text-xs font-semibold text-slate-600">Báo cáo<select className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal" value={report} onChange={(e) => setReport(e.target.value as ReportId)}>{reports.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">Từ ngày<input type="date" className="mt-1 block h-10 rounded-lg border border-slate-200 px-3 text-sm font-normal" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-600">Đến ngày<input type="date" className="mt-1 block h-10 rounded-lg border border-slate-200 px-3 text-sm font-normal" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <Button onClick={() => setApplied({ from, to })}><Play size={14} className="mr-2" />Tải báo cáo</Button>
        <Button variant="outline" onClick={() => void downloadReport()}><Download size={14} className="mr-2" />Xuất CSV</Button>
        <Button variant="outline" disabled={createJob.isPending} onClick={() => createJob.mutate()}>Tạo tác vụ xuất</Button>
      </div>
      {exportError && <p role="alert" className="mt-3 text-sm text-rose-600">{exportError}</p>}
      {createJob.isError && <p role="alert" className="mt-3 text-sm text-rose-600">{createJob.error.message}</p>}
    </section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><header className="border-b border-slate-100 px-5 py-3"><h2 className="font-semibold text-slate-800">Kết quả API</h2></header>{result.isLoading ? <p className="p-5 text-sm text-slate-500">Đang tải báo cáo…</p> : result.isError ? <p role="alert" className="p-5 text-sm text-rose-600">{result.error.message}</p> : <pre className="max-h-[520px] overflow-auto p-5 text-xs leading-5 text-slate-700">{JSON.stringify(result.data, null, 2)}</pre>}</section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><header className="border-b border-slate-100 px-5 py-3"><h2 className="font-semibold text-slate-800">Tác vụ xuất báo cáo</h2></header>{jobs.isLoading ? <p className="p-5 text-sm text-slate-500">Đang tải tác vụ…</p> : <div className="divide-y divide-slate-100">{(() => { const value = jobs.data; const rows = Array.isArray(value) ? value : (value as { data?: Array<Record<string, unknown>> } | undefined)?.data ?? []; return rows.map((job, index) => { const id = String(job.id ?? ""); return <div key={id || index} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"><span className="font-medium text-slate-700">{String(job.reportType ?? job.type ?? id)} <span className="ml-2 text-xs text-slate-500">{String(job.status ?? "")}</span></span><Button size="sm" variant="outline" disabled={!id} onClick={() => void downloadJob(id)}>Tải tệp</Button></div> }) })()}</div>}</section>
  </div>
}
