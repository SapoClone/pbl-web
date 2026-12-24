import { useEffect, useId, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react"
import { Check, ChevronDown, X } from "lucide-react"

// The one dropdown look of the POS page: the selects and the type-to-search fields share it
const PANEL = "absolute top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-[0_10px_30px_-8px_rgba(20,50,45,0.22)]"
const LIST = "max-h-56 overflow-y-auto"
const OPTION = "flex cursor-pointer scroll-mb-10 items-center gap-2 px-3 py-2 text-xs font-normal text-slate-700"

export type PosOption = {
  key: string
  content: ReactNode
  onPick: () => void
  selected?: boolean
  /** The action under the results, always in view */
  footer?: boolean
}

function Listbox({ id, label, options, active, setActive, pick }: { id: string; label: string; options: PosOption[]; active: number; setActive: (i: number) => void; pick: (i: number) => void }) {
  useEffect(() => {
    document.getElementById(`${id}-${active}`)?.scrollIntoView?.({ block: "nearest" })
  }, [id, active])
  return (
    <ul id={id} role="listbox" aria-label={label} className={LIST}>
      {options.map((option, i) => (
        <li
          key={option.key}
          id={`${id}-${i}`}
          role="option"
          aria-selected={i === active}
          // keep the focus on the field: leaving it closes the list
          onMouseDown={(e) => e.preventDefault()}
          // move, not enter: a resting pointer must not take the highlight when the results change
          onMouseMove={() => i !== active && setActive(i)}
          onClick={() => pick(i)}
          className={`${OPTION} ${i === active ? "bg-[#e6f5ee] text-[#147853]" : ""} ${option.footer ? `sticky bottom-0 border-t border-slate-100 font-semibold text-[#147853] ${i === active ? "" : "bg-white"}` : ""}`}
        >
          {option.content}
          {option.selected && <Check size={13} className="ml-auto shrink-0 text-[#16866f]" />}
        </li>
      ))}
    </ul>
  )
}

/** Up, down, enter and escape over a list; true when the key was used */
function listKey(e: KeyboardEvent, open: boolean, count: number, active: number, setActive: (i: number) => void, setOpen: (open: boolean) => void, pick: (i: number) => void) {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!open) setOpen(true)
    else if (count) setActive(e.key === "ArrowDown" ? (active + 1) % count : (active <= 0 ? count : active) - 1)
  } else if (open && e.key === "Enter" && active >= 0 && active < count) pick(active)
  else if (open && e.key === "Escape") {
    e.stopPropagation()
    setOpen(false)
  } else return false
  e.preventDefault()
  return true
}

export function PosSelect({
  label,
  value,
  options,
  onChange,
  className = "",
  buttonClassName = "",
  panelClassName = "left-0"
}: {
  label: string
  value: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
  className?: string
  buttonClassName?: string
  panelClassName?: string
}) {
  const id = useId()
  const [open, setOpenState] = useState(false)
  const [active, setActive] = useState(-1)
  const selected = options.findIndex((o) => o.value === value)
  const setOpen = (next: boolean) => {
    setOpenState(next)
    if (next) setActive(Math.max(0, selected))
  }
  const pick = (i: number) => {
    onChange(options[i].value)
    setOpenState(false)
  }
  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={(e) => {
          e.currentTarget.focus()
          setOpen(!open)
        }}
        onBlur={() => setOpenState(false)}
        onKeyDown={(e) => {
          if (e.key === " " && open) {
            e.preventDefault()
            pick(active)
          } else listKey(e, open, options.length, active, setActive, setOpen, pick)
        }}
        className={`flex w-full items-center justify-between gap-2 text-left outline-none ${buttonClassName}`}
      >
        <span className="truncate">{options[selected]?.label ?? options[0]?.label ?? ""}</span>
        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className={`${PANEL} ${panelClassName} w-max min-w-full max-w-[18rem]`}>
          <Listbox id={id} label={label} active={active} setActive={setActive} pick={pick} options={options.map((o, i) => ({ key: o.value, content: <span>{o.label}</span>, selected: i === selected, onPick: () => onChange(o.value) }))} />
        </div>
      )}
    </div>
  )
}

/** A free text field with a list under it: opens on click, typing or the arrows */
export function PosCombobox({
  label,
  value,
  onText,
  options,
  initialActive = -1,
  status,
  onOpenChange,
  onClear,
  clearLabel,
  adornment,
  inputClassName,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  label: string
  value: string
  onText: (text: string) => void
  options: PosOption[]
  /** What Enter takes before any arrow key; -1: nothing */
  initialActive?: number
  status?: ReactNode
  onOpenChange?: (open: boolean) => void
  onClear?: () => void
  clearLabel?: string
  adornment?: ReactNode
  inputClassName: string
}) {
  const id = useId()
  const [open, setOpenState] = useState(false)
  const [moved, setMoved] = useState<number | null>(null)
  const active = Math.min(moved ?? initialActive, options.length - 1)
  const shown = open && Boolean(options.length || status)
  const setOpen = (next: boolean) => {
    setOpenState(next)
    setMoved(null)
    onOpenChange?.(next)
  }
  const pick = (i: number) => {
    setOpen(false)
    options[i].onPick()
  }
  return (
    <div className="relative mt-1">
      <input
        {...input}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onText(e.target.value)
          setOpen(true)
        }}
        onClick={() => !open && setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!listKey(e, shown, options.length, active, setMoved, setOpen, pick)) input.onKeyDown?.(e)
        }}
        className={inputClassName}
      />
      <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center gap-1.5">
        {adornment}
        {value && onClear && (
          <button
            type="button"
            aria-label={clearLabel}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setOpen(false)
              onClear()
            }}
            className="pointer-events-auto rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
          >
            <X size={13} />
          </button>
        )}
      </div>
      {shown && (
        <div className={`${PANEL} inset-x-0`}>
          {status && <div role="status" className="px-3 py-2 text-xs font-normal text-slate-500">{status}</div>}
          <Listbox id={id} label={label} options={options} active={active} setActive={setMoved} pick={pick} />
        </div>
      )}
    </div>
  )
}
