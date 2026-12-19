import { FileRoute } from "@tanstack/react-router"
import { FinancePage } from "@/features/finance/FinancePage"

export const Route = new FileRoute("/finance").createRoute({
  component: FinancePage
})
