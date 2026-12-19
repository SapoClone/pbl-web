import { FileRoute, redirect } from "@tanstack/react-router"
import { AdminApp, type AdminScreenName } from "@/admin/AdminApp"
import { requireAdminAuthentication } from "./-auth-guards"

const validScreens = new Set<AdminScreenName>([
  "dashboard", "businesses", "business-detail", "business-new", "business-edit", "business-lock",
  "users", "user-detail", "plans", "plan-config", "subscriptions", "subscription-detail",
  "change-plan", "limits", "integrations", "audit",
  "notifications", "notification-new", "notification-detail", "support", "settings"
])

export const Route = new FileRoute('/admin/$screen').createRoute({
  beforeLoad: () => {
    requireAdminAuthentication()
  },
  component: AdminScreen
})

function AdminScreen() {
  const { screen } = Route.useParams()
  if (!validScreens.has(screen as AdminScreenName)) {
    throw redirect({ to: "/admin/$screen", params: { screen: "dashboard" } })
  }

  return <AdminApp screen={screen as AdminScreenName} />
}
