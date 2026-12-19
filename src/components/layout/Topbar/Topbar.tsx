import { useState } from "react"
import { Link, useRouterState } from "@tanstack/react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Bell,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  Store
} from "lucide-react"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification
} from "@/api/insight/notifications"

export function Topbar({
  collapsed,
  onToggleCollapse
}: {
  collapsed: boolean
  onToggleCollapse: () => void
}) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname
  })
  const tokens = useStoreAuth((state) => state.tokens)
  const isDemo = Boolean(tokens?.isDemo)
  const queryClient = useQueryClient()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const unreadQuery = useQuery({
    queryKey: ["notifications-unread-count"],
    queryFn: getUnreadNotificationCount,
    enabled: !isDemo,
    refetchInterval: 60_000
  })
  const notificationsQuery = useQuery({
    queryKey: ["notifications", "recent"],
    queryFn: () => listNotifications({ page: 1, limit: 8 }),
    enabled: !isDemo && notificationsOpen
  })
  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] })
      queryClient.invalidateQueries({ queryKey: ["notifications-unread-count"] })
    }
  })
  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] })
      queryClient.invalidateQueries({ queryKey: ["notifications-unread-count"] })
    }
  })
  const notificationData = notificationsQuery.data
  const notifications: AppNotification[] = Array.isArray(notificationData)
    ? notificationData
    : (notificationData?.data ?? [])
  const unreadCount = Number(unreadQuery.data?.unreadCount ?? unreadQuery.data?.count ?? 0)

  const pathMap: Record<string, string> = {
    "/": "Tổng quan điều hành",
    "/orders": "Quản lý Đơn hàng",
    "/pos": "Bán tại quầy (POS)",
    "/products": "Danh mục & Bảng giá",
    "/inventory": "Quản lý Kho & Tồn",
    "/customers": "Khách hàng & Loyalty",
    "/promotions": "Khuyến mãi & Coupon",
    "/channels": "Kênh bán & Sàn TMĐT",
    "/reports": "Báo cáo Đa kênh",
    "/suppliers": "Nhà cung cấp",
    "/staff": "Nhân viên & Phân quyền",
    "/settings": "Cài đặt Cửa hàng"
  }

  const currentTitle = pathname === "/finance" ? "Tài chính & đối soát" : (pathMap[pathname] ?? "Không gian làm việc")

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur-md sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}
          title={collapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}
          className="shadow-2xs hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 active:scale-95 md:flex"
        >
          {collapsed ? (
            <PanelLeftOpen size={16} />
          ) : (
            <PanelLeftClose size={16} />
          )}
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs"
        >
          <Link
            to="/"
            className="font-medium text-slate-400 transition hover:text-[#16866f]"
          >
            OmniRetail
          </Link>
          <ChevronRight size={12} className="text-slate-300" />
          <span className="font-semibold text-[#163d36]">{currentTitle}</span>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-400 sm:flex">
          <Search size={13} className="text-slate-400" />
          <span>Tìm nhanh (Đơn, SP, Khách)...</span>
          <kbd className="py-0.2 shadow-2xs rounded border border-slate-200 bg-white px-1.5 font-mono text-[10px] font-semibold text-slate-500">
            ⌘K
          </kbd>
        </div>

        <div className="shadow-2xs flex items-center gap-2 rounded-full border border-emerald-200/80 bg-[#e6f5ee]/80 px-3 py-1 text-xs font-semibold text-[#147853]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#16866f]" />
          <Store size={13} />
          <span className="hidden sm:inline">Chi nhánh:</span>
          <span className="max-w-[120px] truncate sm:max-w-none">
            {isDemo ? "CN Quận 1 - Flagship" : "Flagship Store"}
          </span>
        </div>
        {!isDemo && <div className="relative">
          <button
            type="button"
            aria-label="Thông báo"
            aria-expanded={notificationsOpen}
            onClick={() => setNotificationsOpen((open) => !open)}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <Bell size={16} />
            {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-4 text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
          </button>
          {notificationsOpen && <div className="absolute right-0 top-11 z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div><p className="text-sm font-semibold text-slate-800">Thông báo</p><p className="text-xs text-slate-500">{unreadCount} chưa đọc</p></div>
              <button type="button" disabled={unreadCount === 0 || markAllMutation.isPending} onClick={() => markAllMutation.mutate()} className="text-xs font-semibold text-[#16866f] disabled:opacity-40">Đánh dấu tất cả đã đọc</button>
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {notificationsQuery.isLoading ? <div className="p-5 text-center text-sm text-slate-500">Đang tải thông báo…</div> : notificationsQuery.isError ? <div className="p-5 text-center text-sm text-rose-600">Không tải được thông báo.</div> : notifications.length === 0 ? <div className="p-6 text-center text-sm text-slate-500">Chưa có thông báo.</div> : notifications.map((item) => <button key={item.id} type="button" onClick={() => { if (!item.readAt) markReadMutation.mutate(item.id) }} className={`block w-full border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-slate-50 ${item.readAt ? "bg-white" : "bg-emerald-50/50"}`}>
                <span className="flex items-start gap-2"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-slate-200" : "bg-emerald-500"}`} /><span className="min-w-0"><span className="block text-sm font-semibold text-slate-800">{item.title ?? item.type ?? "Thông báo"}</span><span className="mt-0.5 block text-xs leading-5 text-slate-600">{item.message ?? item.body ?? ""}</span>{item.createdAt && <span className="mt-1 block text-[11px] text-slate-400">{new Date(item.createdAt).toLocaleString("vi-VN")}</span>}</span></span>
              </button>)}
            </div>
          </div>}
        </div>}
      </div>
    </header>
  )
}
