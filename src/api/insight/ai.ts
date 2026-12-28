import { gatewayClient } from "@/api/axios"

export type AiColumn = {
  key: string
  label: string
  format: "text" | "money" | "number" | "percent"
}
export type AiBlock = {
  type: "table" | "bar" | "line"
  title: string
  columns: AiColumn[]
  rows: Array<Record<string, string | number | null>>
}
export type AiAnswer = {
  title: string
  summary: string
  findings: string[]
  suggestions: string[]
  blocks: AiBlock[]
  sources: Array<{ report: string; from: string | null; to: string | null; branch: string | null }>
}
export type AiRun = {
  id: string
  conversationId: string
  question: string
  status: "running" | "done" | "failed"
  result: AiAnswer | null
}
export type StartAiRunInput = {
  /** This service only knows branch ids, so the names go along */
  branches: Array<{ id: string; name: string }>
} & (
  | { kind: "chat"; question: string; conversationId?: string }
  | { kind: "branch"; from: string; to: string }
)

const RUNS = "/insight/api/v1/insight/ai/runs"

export const startAiRun = async (input: StartAiRunInput) =>
  (await gatewayClient.post<Pick<AiRun, "id" | "conversationId" | "status">>(RUNS, input)).data
export const getAiRun = async (id: string) =>
  (await gatewayClient.get<AiRun>(`${RUNS}/${id}`)).data
