import { useMutation } from "@tanstack/react-query"
import { Loader2, Sparkles } from "lucide-react"
import { getApiErrorMessage } from "@/api/axios"
import { startAiRun } from "@/api/insight/ai"
import { AiAlert, AiRunView, useAiRun } from "./AiRunView"

export function BranchAiAnalysis({ from, to, branches }: {
  from: string
  to: string
  branches: Array<{ id: string; name: string }>
}) {
  const start = useMutation({ mutationFn: () => startAiRun({ kind: "branch", from, to, branches }) })
  const { isRunning } = useAiRun(start.data?.id)
  const busy = start.isPending || isRunning
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_3px_15px_rgba(20,50,45,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#163d36]">Phân tích bằng AI</h2>
          <p className="text-sm text-slate-500">Nhận xét điểm mạnh, điểm cần chú ý và việc nên làm của từng chi nhánh trong kỳ này.</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => start.mutate()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#16866f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#12705d] disabled:opacity-60"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {start.data ? "Phân tích lại" : "Phân tích bằng AI"}
        </button>
      </div>
      {start.isError ? <AiAlert>{getApiErrorMessage(start.error, "Không gửi được yêu cầu")}</AiAlert> : null}
      {start.data ? <AiRunView id={start.data.id} /> : null}
    </section>
  )
}
