import { describe, expect, it } from "vitest"
import { getChannelProvider, OFFERED_PROVIDERS } from "./providers"

describe("Shopee is hidden while its integration is unfinished", () => {
  it("is not offered for a new connection", () => {
    expect(OFFERED_PROVIDERS.map((p) => p.id)).toEqual(["LAZADA", "WOOCOMMERCE"])
  })

  it("keeps the controls of a shop that was already connected", () => {
    expect(getChannelProvider("SHOPEE")).toMatchObject({
      name: "Shopee",
      supportsOAuth: true,
      supportsTokenRefresh: true,
      supportsInventorySync: true,
      supportsProductSync: true
    })
  })
})
