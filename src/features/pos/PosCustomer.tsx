import { useEffect, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { isAxiosError } from "axios"
import { Plus, UserRound, X } from "lucide-react"
import { getApiErrorMessage } from "@/api/axios"
import { createCustomer, listCustomers, type Customer } from "@/api/customer/customers"
import { Button } from "@/components/ui/button"
import { PosCombobox, type PosOption } from "./PosDropdown"

const SOURCE_LABELS: Record<string, string> = {
  POS: "Tại quầy",
  STORE: "Tại quầy",
  WEBSITE: "Website",
  LAZADA: "Lazada",
  SHOPEE: "Shopee",
  TIKTOK_SHOP: "TikTok",
  OTHER: "Khác"
}

/** What the order keeps: the text of the field, and the profile when one was picked */
export type PosCustomerChoice = { customerName: string; customerId?: string; customerPhone?: string }

export function PosCustomerPicker({
  value,
  isDemo,
  onChange,
  onCreate
}: {
  value: PosCustomerChoice
  isDemo: boolean
  onChange: (next: PosCustomerChoice) => void
  /** Absent when the user may not create customers */
  onCreate?: (typed: string) => void
}) {
  const [open, setOpen] = useState(false)
  // a picked customer's name is not a search
  const text = value.customerId ? "" : value.customerName.trim()
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 250)
    return () => clearTimeout(timer)
  }, [text])
  const search = useQuery({
    queryKey: ["pos-customers", settled],
    queryFn: () => listCustomers({ q: settled || undefined, page: 1, limit: 20 }),
    enabled: open && !isDemo,
    retry: false
  })
  // never offer the results of another text: Enter would take the wrong person
  const found = settled === text ? (search.data?.items ?? []) : []
  const searching = settled !== text || search.isLoading

  const options: PosOption[] = found.map((customer) => ({
    key: customer.id,
    selected: customer.id === value.customerId,
    onPick: () => onChange({ customerName: customer.name, customerId: customer.id, customerPhone: customer.phone ?? undefined }),
    content: (
      <>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{customer.name}</span>
          <span className="block text-[11px] tabular-nums text-slate-400">{customer.phone ?? "Chưa có SĐT"}</span>
        </span>
        {customer.source && (
          <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
            {SOURCE_LABELS[customer.source] ?? customer.source}
          </span>
        )}
      </>
    )
  }))
  if (onCreate && !isDemo) {
    options.push({
      key: "create",
      footer: true,
      onPick: () => onCreate(text),
      content: (
        <>
          <Plus size={13} className="shrink-0" />
          <span className="truncate">Thêm khách mới{text ? `: ${text}` : ""}</span>
        </>
      )
    })
  }

  return (
    <div>
      <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <UserRound size={13} className="text-[#16866f]" />
        Khách hàng (Gõ tên hoặc SĐT)
      </span>
      <PosCombobox
        id="pos-customer"
        label="Khách hàng"
        value={value.customerName}
        onText={(customerName) => onChange({ customerName, customerId: undefined, customerPhone: undefined })}
        onClear={() => onChange({ customerName: "", customerId: undefined, customerPhone: undefined })}
        clearLabel="Bỏ chọn khách hàng"
        adornment={value.customerPhone && <span className="text-[11px] tabular-nums text-slate-400">{value.customerPhone}</span>}
        options={options}
        // with text typed, Enter takes the first match, or "add new" when nothing matches
        initialActive={text && !searching ? 0 : -1}
        status={
          isDemo ? undefined : searching ? "Đang tìm khách hàng..." : search.isError ? (
            <span className="text-red-600">Không tải được danh sách khách hàng.</span>
          ) : !found.length ? (
            "Không tìm thấy khách hàng."
          ) : undefined
        }
        onOpenChange={setOpen}
        // Enter in this field never pays the order
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        placeholder="Khách lẻ (Bỏ trống nếu khách vãng lai)"
        inputClassName={`h-9 w-full text-ellipsis rounded-lg border border-slate-200 pl-3 text-xs outline-none focus:border-[#16866f] ${value.customerPhone ? "pr-32 font-semibold text-[#163d36]" : "pr-9"}`}
      />
    </div>
  )
}

export function PosNewCustomerModal({
  typed,
  onClose,
  onCreated
}: {
  /** What the cashier had typed: digits are the phone, anything else the name */
  typed: string
  onClose: () => void
  onCreated: (customer: Customer, phone: string) => void
}) {
  const queryClient = useQueryClient()
  const isPhone = /^[+\d\s().-]*\d[+\d\s().-]*$/.test(typed)
  const [name, setName] = useState(isPhone ? "" : typed)
  const [phone, setPhone] = useState(isPhone ? typed : "")
  const create = useMutation({
    mutationFn: () => createCustomer({ name: name.trim(), phone: phone.trim(), source: "POS" }),
    onSuccess: (customer) => {
      void queryClient.invalidateQueries({ queryKey: ["pos-customers"] })
      void queryClient.invalidateQueries({ queryKey: ["customers"] })
      onCreated(customer, phone.trim())
    }
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim() && phone.trim() && !create.isPending) create.mutate()
  }
  const inputClass = "mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-[#16866f]"

  return (
    <div
      className="backdrop-blur-xs fixed inset-0 z-[70] flex items-center justify-center bg-[#163d36]/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Thêm khách mới"
      onKeyDown={(e) => e.key === "Escape" && !create.isPending && onClose()}
    >
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <h2 className="text-lg font-semibold text-[#163d36]">Thêm khách mới</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-slate-400 hover:text-slate-700">
            <X size={19} />
          </button>
        </div>
        <div className="mt-4 space-y-4 text-xs">
          <label className="block font-medium text-slate-600">
            Tên khách hàng *
            <input autoFocus={isPhone || !typed} required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </label>
          <label className="block font-medium text-slate-600">
            Số điện thoại *
            <input autoFocus={!isPhone && Boolean(typed)} required type="tel" inputMode="tel" maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="VD: 0912345678" className={inputClass} />
          </label>
          {create.isError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-medium text-red-600">
              {isAxiosError(create.error) && create.error.response?.status === 409
                ? "Số điện thoại này đã có khách dùng. Đóng cửa sổ và gõ số này vào ô khách hàng để chọn."
                : getApiErrorMessage(create.error, "Không tạo được khách hàng.")}
            </p>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={create.isPending} className="bg-[#16866f] text-white hover:bg-[#0f705d]">
            {create.isPending ? "Đang lưu..." : "Lưu khách hàng"}
          </Button>
        </div>
      </form>
    </div>
  )
}
