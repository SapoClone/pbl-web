import { fireEvent, render, screen } from "@testing-library/react"
import { DashboardHeader } from "./DashboardHeader"

describe("overview date range", () => {
  it("applies the selected range without navigating away", () => {
    const onApply = vi.fn()
    render(
      <DashboardHeader
        section="overview"
        dateRange={{ from: "2026-12-01", to: "2026-12-07" }}
        onDateRangeApply={onApply}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: /01\/12\/2026/ }))
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-03" } })
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-12-09" } })
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }))

    expect(onApply).toHaveBeenCalledWith({ from: "2026-12-03", to: "2026-12-09" })
  })
})
