# Admin API

Platform admin calls use `/platform/api/v1/admin/*` on the configured `API_URL`.
Insight and integration calls use the same gateway host, with their respective
`/insight/api/v1/admin/*` and `/integration/api/v1/admin/*` prefixes. All clients
share the admin token refresh flow, except the isolated support viewer.

Source contracts:
- https://sapoclone.github.io/pbl-api/swagger/
- https://github.com/sapoclone/pbl-api/blob/main/docs/guides/platform-admin-api.md

Use `/admin/login` with a platform admin account. Store accounts cannot call
admin endpoints. Creating/updating plans and platform admins, updating settings,
and resyncing subscriptions require `super_admin`.

Real admin API calls are the default. To explicitly enable the existing local
admin fixtures in development, set `VITE_USE_MOCK_ADMIN=true` and restart Vite.

Implemented connections include profile/logout, tenants, accounts/sessions,
platform admins, plans, subscriptions/events/payments/change-plan, usage and
settings. Adapters translate backend envelopes, memberships, quotas, dates and
UUIDs to the existing screen models. Lists used for local filtering/dashboard
totals collect all pages. A failed request surfaces an error instead of creating
a fake account from a tenant ID. Plan changes run the server quota check first.

The November 2026 Swagger additions are connected:

- Dashboard: insight overview, daily completed sales (real counts, zero days
  included), and structured watchlist. The applied range goes to the server;
  the chart supports at most 92 days. No jobs/monitoring placeholder is needed.
- Integrations: cross-tenant connections/detail, flat paginated sync history and
  webhook events, health check, disconnect with a reason and idempotency key.
  Providers are Shopee/Lazada. Environment and sync on/off flags are omitted
  because the backend has no such fields. Missing projection names fall back to IDs.
- Audit: structured actors, scopes and targets, server filters and action codes;
  account/tenant detail screens also read recent audit entries.
- Announcements: draft create/edit/delete, explicit send/schedule, cancel,
  audience preview, and all four structured audience variants. A saved draft ID
  is retained if send fails, so a retry does not create another announcement.
- Support: real tenant selection, start/history/end, an isolated read-only
  viewer for tenant details, branches and products, and an expiry banner.
  The support token lives only in component memory (not auth storage, URLs,
  query keys, or React Query data). It never replaces the admin token and has
  no refresh flow. Navigating away discards it; an active session can still be
  ended from history. This is a limited admin viewer, not the full tenant UI.

Jobs and monitoring were removed from the admin navigation by product choice.
Their old fixtures are retained; their unavailable flags do not affect the
newly connected screens.

Response details not modeled in Swagger were verified against the backend's
`docs/specs/2026-10-28-api-contracts/04-platform-admin.md` and the guides
`admin-dashboard-announcements.md`, `admin-integration.md`, `support-sessions.md`.
Dashboard read models may lack pre-deployment history/projection names. The web
does not automatically trigger subscription resync or any production mutation.

The backend currently does not send owner-invitation emails. Creating a store
for an existing owner account is recommended by the backend guide.

Validation:
```sh
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run src/api/admin/adminApi.test.ts src/api/admin/adminApi.integration.test.ts src/api/admin/adminLiveApi.test.ts
node node_modules/vite/bin/vite.js build
```

Contract tests mock the HTTP boundary; they do not create production records.
End-to-end validation requires a real platform admin account.
