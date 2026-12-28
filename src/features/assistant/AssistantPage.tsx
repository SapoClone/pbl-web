import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MessageSquarePlus, Send, Sparkles } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { getApiErrorMessage } from "@/api/axios"
import { startAiRun } from "@/api/insight/ai"
import { listBranches } from "@/api/platform/branches"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { AiAlert, AiRunView, useAiRun } from "./AiRunView"

const SUGGESTIONS = [
  "Doanh thu 7 ngày qua so với tuần trước thế nào?",
  "Chi nhánh nào đang bán tốt nhất, chi nhánh nào cần chú ý?",
  "Sản phẩm nào bán chạy nhất tháng này?",
  "Sản phẩm nào sắp hết hàng?"
]

export function AssistantPage() {
  const tenantId = useStoreAuth((state) => state.tokens?.tenantId)
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState("")
  const [conversationId, setConversationId] = useState<string>()
  const [turns, setTurns] = useState<Array<{ runId: string; question: string }>>([])
  const lastTurn = useRef<HTMLElement>(null)

  const start = useMutation({
    mutationFn: async (question: string) => {
      // without the names the answer still works, with short ids
      const branches = await queryClient
        .ensureQueryData({ queryKey: ["branches", tenantId], queryFn: listBranches })
        .then(({ data }) => data.map(({ id, name }) => ({ id, name })), () => [])
      return startAiRun({ kind: "chat", question, conversationId, branches })
    },
    onSuccess: (run, question) => {
      setConversationId(run.conversationId)
      setTurns((current) => [...current, { runId: run.id, question }])
      setDraft("")
    }
  })
  const { isRunning } = useAiRun(turns.at(-1)?.runId)
  const busy = start.isPending || isRunning

  useEffect(() => {
    lastTurn.current?.scrollIntoView({ block: "start" })
  }, [turns.length, isRunning])

  const ask = (question: string) => {
    if (question.trim() && !busy) start.mutate(question.trim())
  }
  const reset = () => {
    setTurns([])
    setConversationId(undefined)
    setDraft("")
    start.reset()
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-4xl flex-col">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#163d36]">Trợ lý AI</h1>
          <p className="mt-1 text-sm text-slate-500">Hỏi về doanh thu, sản phẩm, tồn kho và chi nhánh. Số liệu lấy từ báo cáo của cửa hàng.</p>
        </div>
        {turns.length ? (
          <button
            type="button" onClick={reset} disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <MessageSquarePlus size={16} /> Cuộc trò chuyện mới
          </button>
        ) : null}
      </header>

      <div className="flex-1 space-y-5 py-6">
        {turns.length === 0 ? (
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#163d36]"><Sparkles size={16} className="text-[#16866f]" /> Bạn có thể hỏi</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion} type="button" disabled={start.isPending} onClick={() => ask(suggestion)}
                  className="rounded-lg border border-slate-200 px-4 py-3 text-left text-sm text-slate-700 transition hover:border-[#16866f] hover:bg-[#f0f8f5]"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {turns.map((turn, index) => (
          <article key={turn.runId} ref={index === turns.length - 1 ? lastTurn : undefined} className="scroll-mt-20 space-y-3">
            <p className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-xl bg-[#16866f] px-4 py-2.5 text-sm text-white">{turn.question}</p>
            <div className="rounded-xl border border-slate-200 bg-white p-5"><AiRunView id={turn.runId} /></div>
          </article>
        ))}
        {start.isError ? <AiAlert>{getApiErrorMessage(start.error, "Không gửi được câu hỏi")}</AiAlert> : null}
      </div>

      <form
        onSubmit={(event) => { event.preventDefault(); ask(draft) }}
        className="sticky bottom-4 flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-[0_3px_15px_rgba(20,50,45,0.08)]"
      >
        <textarea
          aria-label="Câu hỏi" rows={2} maxLength={1000} value={draft}
          placeholder="Ví dụ: Tháng này kênh nào mang lại nhiều doanh thu nhất?"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              ask(draft)
            }
          }}
          className="min-w-0 flex-1 resize-none border-0 bg-transparent px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400"
        />
        <button
          type="submit" disabled={busy || !draft.trim()}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#16866f] px-4 text-sm font-semibold text-white transition hover:bg-[#12705d] disabled:opacity-50"
        >
          <Send size={16} /> Gửi
        </button>
      </form>
    </div>
  )
}
