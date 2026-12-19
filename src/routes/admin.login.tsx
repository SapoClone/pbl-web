import { FileRoute } from "@tanstack/react-router"
import { AuthPage } from "@/components/auth/AuthPage"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { redirect } from "@tanstack/react-router"

export const Route = new FileRoute('/admin/login').createRoute({
  beforeLoad: () => {
    if (useStoreAuth.getState().tokens) {
      throw redirect({ to: "/admin/$screen", params: { screen: "businesses" } })
    }
  },
  component: () => <AuthPage mode="login" />
})
