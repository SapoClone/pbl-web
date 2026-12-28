import { Route as rootRoute } from './routes/__root'
import { Route as SuppliersImport } from './routes/suppliers'
import { Route as StaffImport } from './routes/staff'
import { Route as SettingsImport } from './routes/settings'
import { Route as ResetPasswordImport } from './routes/reset-password'
import { Route as ReportsImport } from './routes/reports'
import { Route as RegisterImport } from './routes/register'
import { Route as PromotionsImport } from './routes/promotions'
import { Route as ProductsImport } from './routes/products'
import { Route as PosImport } from './routes/pos'
import { Route as OrdersImport } from './routes/orders'
import { Route as OnboardingTenantImport } from './routes/onboarding-tenant'
import { Route as LoginImport } from './routes/login'
import { Route as InventoryImport } from './routes/inventory'
import { Route as ForgotPasswordImport } from './routes/forgot-password'
import { Route as FinanceImport } from './routes/finance'
import { Route as CustomersImport } from './routes/customers'
import { Route as ChannelsImport } from './routes/channels'
import { Route as AssistantImport } from './routes/assistant'
import { Route as IndexImport } from './routes'
import { Route as AdminLoginImport } from './routes/admin.login'
import { Route as AdminScreenImport } from './routes/admin.$screen'

const AssistantRoute = AssistantImport.update({
  path: '/assistant',
  getParentRoute: () => rootRoute,
} as any)

const SuppliersRoute = SuppliersImport.update({
  path: '/suppliers',
  getParentRoute: () => rootRoute,
} as any)

const StaffRoute = StaffImport.update({
  path: '/staff',
  getParentRoute: () => rootRoute,
} as any)

const SettingsRoute = SettingsImport.update({
  path: '/settings',
  getParentRoute: () => rootRoute,
} as any)

const ResetPasswordRoute = ResetPasswordImport.update({
  path: '/reset-password',
  getParentRoute: () => rootRoute,
} as any)

const ReportsRoute = ReportsImport.update({
  path: '/reports',
  getParentRoute: () => rootRoute,
} as any)

const RegisterRoute = RegisterImport.update({
  path: '/register',
  getParentRoute: () => rootRoute,
} as any)

const PromotionsRoute = PromotionsImport.update({
  path: '/promotions',
  getParentRoute: () => rootRoute,
} as any)

const ProductsRoute = ProductsImport.update({
  path: '/products',
  getParentRoute: () => rootRoute,
} as any)

const PosRoute = PosImport.update({
  path: '/pos',
  getParentRoute: () => rootRoute,
} as any)

const OrdersRoute = OrdersImport.update({
  path: '/orders',
  getParentRoute: () => rootRoute,
} as any)

const OnboardingTenantRoute = OnboardingTenantImport.update({
  path: '/onboarding-tenant',
  getParentRoute: () => rootRoute,
} as any)

const LoginRoute = LoginImport.update({
  path: '/login',
  getParentRoute: () => rootRoute,
} as any)

const InventoryRoute = InventoryImport.update({
  path: '/inventory',
  getParentRoute: () => rootRoute,
} as any)

const ForgotPasswordRoute = ForgotPasswordImport.update({
  path: '/forgot-password',
  getParentRoute: () => rootRoute,
} as any)

const FinanceRoute = FinanceImport.update({
  path: '/finance',
  getParentRoute: () => rootRoute,
} as any)

const CustomersRoute = CustomersImport.update({
  path: '/customers',
  getParentRoute: () => rootRoute,
} as any)

const ChannelsRoute = ChannelsImport.update({
  path: '/channels',
  getParentRoute: () => rootRoute,
} as any)

const IndexRoute = IndexImport.update({
  path: '/',
  getParentRoute: () => rootRoute,
} as any)

const AdminLoginRoute = AdminLoginImport.update({
  path: '/admin/login',
  getParentRoute: () => rootRoute,
} as any)

const AdminScreenRoute = AdminScreenImport.update({
  path: '/admin/$screen',
  getParentRoute: () => rootRoute,
} as any)
declare module '@tanstack/react-router' {
  interface FileRoutesByPath {
    '/': {
      preLoaderRoute: typeof IndexImport
      parentRoute: typeof rootRoute
    }
    '/channels': {
      preLoaderRoute: typeof ChannelsImport
      parentRoute: typeof rootRoute
    }
    '/customers': {
      preLoaderRoute: typeof CustomersImport
      parentRoute: typeof rootRoute
    }
    '/forgot-password': {
      preLoaderRoute: typeof ForgotPasswordImport
      parentRoute: typeof rootRoute
    }
    '/finance': {
      preLoaderRoute: typeof FinanceImport
      parentRoute: typeof rootRoute
    }
    '/inventory': {
      preLoaderRoute: typeof InventoryImport
      parentRoute: typeof rootRoute
    }
    '/login': {
      preLoaderRoute: typeof LoginImport
      parentRoute: typeof rootRoute
    }
    '/onboarding-tenant': {
      preLoaderRoute: typeof OnboardingTenantImport
      parentRoute: typeof rootRoute
    }
    '/orders': {
      preLoaderRoute: typeof OrdersImport
      parentRoute: typeof rootRoute
    }
    '/pos': {
      preLoaderRoute: typeof PosImport
      parentRoute: typeof rootRoute
    }
    '/products': {
      preLoaderRoute: typeof ProductsImport
      parentRoute: typeof rootRoute
    }
    '/promotions': {
      preLoaderRoute: typeof PromotionsImport
      parentRoute: typeof rootRoute
    }
    '/register': {
      preLoaderRoute: typeof RegisterImport
      parentRoute: typeof rootRoute
    }
    '/reports': {
      preLoaderRoute: typeof ReportsImport
      parentRoute: typeof rootRoute
    }
    '/reset-password': {
      preLoaderRoute: typeof ResetPasswordImport
      parentRoute: typeof rootRoute
    }
    '/settings': {
      preLoaderRoute: typeof SettingsImport
      parentRoute: typeof rootRoute
    }
    '/staff': {
      preLoaderRoute: typeof StaffImport
      parentRoute: typeof rootRoute
    }
    '/assistant': {
      preLoaderRoute: typeof AssistantImport
      parentRoute: typeof rootRoute
    }
    '/suppliers': {
      preLoaderRoute: typeof SuppliersImport
      parentRoute: typeof rootRoute
    }
    '/admin/$screen': {
      preLoaderRoute: typeof AdminScreenImport
      parentRoute: typeof rootRoute
    }
    '/admin/login': {
      preLoaderRoute: typeof AdminLoginImport
      parentRoute: typeof rootRoute
    }
  }
}
export const routeTree = rootRoute.addChildren([
  IndexRoute,
  AssistantRoute,
  ChannelsRoute,
  CustomersRoute,
  ForgotPasswordRoute,
  FinanceRoute,
  InventoryRoute,
  LoginRoute,
  OnboardingTenantRoute,
  OrdersRoute,
  PosRoute,
  ProductsRoute,
  PromotionsRoute,
  RegisterRoute,
  ReportsRoute,
  ResetPasswordRoute,
  SettingsRoute,
  StaffRoute,
  SuppliersRoute,
  AdminScreenRoute,
  AdminLoginRoute,
])
