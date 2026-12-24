import { FileRoute, useNavigate, useRouterState } from "@tanstack/react-router"
import { ProductsPage } from "@/features/products/ProductsPage"

function ProductsRouteView() {
  const requestedTab = useRouterState({
    select: (state) => new URLSearchParams(state.location.searchStr).get("tab")
  })
  const navigate = useNavigate()
  return (
    <ProductsPage
      requestedTab={requestedTab}
      onTabChange={(tab) => void navigate({ to: "/products", search: { tab } as never })}
    />
  )
}

export const Route = new FileRoute("/products").createRoute({
  component: ProductsRouteView
})
