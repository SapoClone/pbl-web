import { ChevronRight, X } from "lucide-react"
import type { MarketplaceProvider } from "@/api/integration"
import { CHANNEL_PROVIDERS } from "./providers"

/** Provider picker opened by "Thêm kênh"; hands off to the provider's own connect modal. */
export function AddChannelModal({
  onClose,
  onSelect
}: {
  onClose: () => void
  onSelect: (provider: MarketplaceProvider) => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#163d36]/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-channel-title"
    >
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2
              id="add-channel-title"
              className="text-xl font-semibold text-[#163d36]"
            >
              Thêm kênh bán hàng
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Chọn nền tảng cần kết nối.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <ul className="mt-4 space-y-2.5">
          {CHANNEL_PROVIDERS.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(p.id)}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-[#fcfdfd] p-3.5 text-left transition hover:border-[#16866f]/50 hover:bg-[#f2fbf6]"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${p.badgeClassName}`}
                >
                  {p.code}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#163d36]">
                    {p.name}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {p.summary}
                  </span>
                </span>
                <ChevronRight size={16} className="text-slate-400" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
