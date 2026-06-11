import * as RadixSelect from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Select({
  value,
  onValueChange,
  placeholder,
  options,
  className,
  disabled,
}: {
  value: string | undefined
  onValueChange: (value: string) => void
  placeholder?: string
  options: Array<{ value: string; label: string; hint?: string }>
  className?: string
  disabled?: boolean
}) {
  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <RadixSelect.Trigger
        className={cn(
          'inline-flex h-8 items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 text-[13px] font-medium text-ink shadow-card outline-none transition-colors select-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-50 data-[placeholder]:text-ink-3',
          className,
        )}
      >
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon>
          <ChevronDown className="size-3.5 text-ink-3" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={5}
          className="z-[60] max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-y-auto rounded-xl border border-line bg-overlay p-1 shadow-pop backdrop-blur-xl data-[state=open]:animate-pop-in"
        >
          <RadixSelect.Viewport>
            {options.map((opt) => (
              <RadixSelect.Item
                key={opt.value}
                value={opt.value}
                className="flex cursor-default items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-[13px] text-ink outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-white"
              >
                <div className="min-w-0">
                  <RadixSelect.ItemText>{opt.label}</RadixSelect.ItemText>
                  {opt.hint ? (
                    <div className="truncate text-[11px] opacity-60">{opt.hint}</div>
                  ) : null}
                </div>
                <RadixSelect.ItemIndicator>
                  <Check className="size-3.5" />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  )
}
