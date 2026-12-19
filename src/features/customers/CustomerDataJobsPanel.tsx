import { useState } from "react"
import { Button } from "@/components/ui/button"
import { createCustomerExportJob, createCustomerImportJob, findDuplicateCustomers, getCustomerExportJob, getCustomerImportJob, getCustomerImportTemplate, mergeCustomers } from "@/api/customer/advanced"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"

const errorText = (e: unknown) => e instanceof Error ? e.message : "Không hoàn tất được tác vụ."
const download = (blob: Blob, name: string) => { const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url) }

export function CustomerDataJobsPanel({ onImported }: { onImported: () => void }) {
  const isDemo = Boolean(useStoreAuth((s) => s.tokens?.isDemo))
  const [file, setFile] = useState<File | null>(null)
  const [policy, setPolicy] = useState<"SKIP" | "UPDATE">("SKIP")
  const [working, setWorking] = useState("")
  const [error, setError] = useState("")
  const [job, setJob] = useState<Record<string, unknown> | null>(null)
  const [duplicates, setDuplicates] = useState<Record<string, unknown> | null>(null)
  const [sourceId, setSourceId] = useState("")
  const [targetId, setTargetId] = useState("")
  const run = async (kind: string, fn: () => Promise<unknown>) => { setWorking(kind); setError(""); setJob(null); try { const data = await fn(); setJob(data as Record<string, unknown>) } catch (e) { setError(errorText(e)) } finally { setWorking("") } }
  const importJob = () => file && run("import", async () => {
    const created = await createCustomerImportJob({ csvContent: await file.text(), conflictPolicy: policy })
    const id = String(created.id ?? "")
    return id ? await getCustomerImportJob(id) : created
  }).then(() => onImported())
  const exportJob = () => run("export", async () => {
    const created = await createCustomerExportJob({})
    const id = String(created.id ?? "")
    if (!id) throw new Error("API không trả về mã tác vụ xuất")
    const output = await getCustomerExportJob(id)
    const csv = String(output.resultCsv ?? output.csv ?? "")
    if (csv) download(new Blob([csv], { type: "text/csv;charset=utf-8" }), `khach-hang-${id}.csv`)
    return output
  })
  const loadDuplicates = () => run("duplicates", async () => { const data = await findDuplicateCustomers(); setDuplicates(data as unknown as Record<string, unknown>); return data })
  const merge = () => run("merge", () => mergeCustomers(sourceId, targetId, "Gộp hồ sơ trùng"))
  if (isDemo) return null
  return <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
    <div className="mb-4"><h2 className="text-sm font-semibold text-slate-800">Nhập, xuất và làm sạch dữ liệu khách hàng</h2><p className="mt-1 text-xs text-slate-500">Các thao tác chạy qua API jobs của backend; xuất CSV sẽ ẩn bớt số điện thoại nếu tài khoản thiếu quyền cập nhật khách hàng.</p></div>
    <div className="grid gap-4 xl:grid-cols-3">
      <div className="rounded-xl border border-slate-100 p-4"><h3 className="text-sm font-semibold">Nhập CSV nền</h3><input type="file" accept=".csv,text/csv" className="mt-3 block w-full text-xs" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /><select value={policy} onChange={(e) => setPolicy(e.target.value as "SKIP" | "UPDATE")} className="mt-3 h-9 w-full rounded-lg border border-slate-200 px-2 text-xs"><option value="SKIP">Bỏ qua dòng trùng</option><option value="UPDATE">Cập nhật hồ sơ trùng</option></select><div className="mt-3 flex gap-2"><Button size="sm" variant="outline" onClick={async () => { try { download(await getCustomerImportTemplate(), "mau-nhap-khach-hang.csv") } catch (e) { setError(errorText(e)) } }}>Tải mẫu</Button><Button size="sm" disabled={!file || Boolean(working)} onClick={() => void importJob()}>{working === "import" ? "Đang nhập…" : "Tạo tác vụ"}</Button></div></div>
      <div className="rounded-xl border border-slate-100 p-4"><h3 className="text-sm font-semibold">Xuất CSV nền</h3><p className="mt-2 text-xs text-slate-500">Tạo export job và tải kết quả khi API trả CSV.</p><Button size="sm" className="mt-3" disabled={Boolean(working)} onClick={() => void exportJob()}>{working === "export" ? "Đang xuất…" : "Tạo và tải CSV"}</Button></div>
      <div className="rounded-xl border border-slate-100 p-4"><h3 className="text-sm font-semibold">Hồ sơ trùng</h3><p className="mt-2 text-xs text-slate-500">Dò trùng, sau đó nhập ID hồ sơ nguồn và đích để gộp.</p><Button size="sm" variant="outline" className="mt-3" disabled={Boolean(working)} onClick={() => void loadDuplicates()}>Tìm hồ sơ trùng</Button><div className="mt-3 grid gap-2"><input className="h-9 rounded-lg border border-slate-200 px-2 text-xs" value={sourceId} onChange={(e) => setSourceId(e.target.value)} placeholder="ID hồ sơ nguồn" /><input className="h-9 rounded-lg border border-slate-200 px-2 text-xs" value={targetId} onChange={(e) => setTargetId(e.target.value)} placeholder="ID hồ sơ đích" /><Button size="sm" variant="outline" disabled={!sourceId || !targetId || sourceId === targetId || Boolean(working)} onClick={() => void merge()}>Gộp hồ sơ</Button></div></div>
    </div>
    {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {job && <pre className="mt-4 max-h-64 overflow-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{JSON.stringify(job, null, 2)}</pre>}
    {duplicates && <pre className="mt-4 max-h-64 overflow-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{JSON.stringify(duplicates, null, 2)}</pre>}
  </section>
}
