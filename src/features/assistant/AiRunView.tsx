import { useQuery } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { getApiErrorMessage } from "@/api/axios"
import { getAiRun } from "@/api/insight/ai"
import { AiAnswerView } from "./AiAnswerView"

/** The run, read again until it has an answer */
export function useAiRun(id: string | undefined) {
  const query = useQuery({
    queryKey: ["insight", "ai-run", id],
    queryFn: () => getAiRun(id!),
    enabled: Boolean(id),
    refetchInterval: ({ state }) => (state.data?.status === "running" ? 1500 : false),
    refetchOnWindowFocus: false,
    staleTime: Infinity
  })
  return { ...query, isRunning: Boolean(id) && !query.isError && (query.data?.status ?? "running") === "running" }
}

export function AiAlert({ children }: { children: string }) {
  return (
    <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{children}</p>
  )
}

export function AiRunView({ id }: { id: string }) {
  const { data, error, isRunning } = useAiRun(id)
  if (isRunning) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2 size={16} className="animate-spin text-[#16866f]" /> Đang đọc báo cáo và viết câu trả lời…
      </p>
    )
  }
  if (data?.status === "done" && data.result) return <AiAnswerView answer={data.result} />
  return (
    <AiAlert>
      {error ? getApiErrorMessage(error, "Không tải được câu trả lời") : "AI không trả lời được câu này. Hãy thử lại hoặc hỏi ngắn gọn hơn."}
    </AiAlert>
  )
}
