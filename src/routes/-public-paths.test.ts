import { describe, expect, it, beforeEach } from "vitest"
import { useStoreAuth } from "@/store/zustand/useStoreAuth"
import { Route } from "./__root"

const enter = (pathname: string) =>
  (Route.options.beforeLoad as unknown as (ctx: { location: { pathname: string } }) => void)({ location: { pathname } })

describe("pages open without signing in", () => {
  beforeEach(() => useStoreAuth.getState().clearTokens())

  it("opens the link of the password reset e-mail", () => {
    expect(() => enter("/reset-password")).not.toThrow()
  })

  it("still sends a visitor of the store to the login page", () => {
    expect(() => enter("/orders")).toThrow()
  })
})
