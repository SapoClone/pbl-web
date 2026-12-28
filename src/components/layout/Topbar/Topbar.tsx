import { Link, useRouterState } from "@tanstack/react-router"
import {
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen
} from "lucide-react"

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

  const pathMap: Record<string, string> = {
    "/": "Tổng quan điều hành",
    "/orders": "Quản lý Đơn hàng",
    "/pos": "Bán tại quầy (POS)",
    "/products": "Danh mục & Bảng giá",
    "/inventory": "Quản lý Kho & Tồn",
    "/customers": "Khách hàng & Loyalty",
    "/promotions": "Khuyến mãi & Coupon",
    "/channels": "Kênh bán hàng",
    "/reports": "Báo cáo Đa kênh",
    "/assistant": "Trợ lý AI",
    "/suppliers": "Nhà cung cấp",
    "/staff": "Nhân viên & Phân quyền",
    "/settings": "Cài đặt Cửa hàng"
  }

  const currentTitle = pathname === "/finance" ? "Tài chính & đối soát" : (pathMap[pathname] ?? "Không gian làm việc")

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-start border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur-md sm:px-6">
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
    </header>
  )
}
