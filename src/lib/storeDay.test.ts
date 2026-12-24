import { describe, expect, it } from "vitest"
import { storeDay } from "./storeDay"

describe("storeDay", () => {
  it("is the Vietnam day, also between midnight and 07:00 when UTC is still on the day before", () => {
    expect(storeDay(new Date("2026-12-24T18:30:00.000Z"))).toBe("2026-12-25")
    expect(storeDay(new Date("2026-12-25T10:00:00.000Z"))).toBe("2026-12-25")
    expect(storeDay(new Date("2026-12-31T17:00:00.000Z"))).toBe("2027-01-01")
  })
})
