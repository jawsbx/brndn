import * as RadixPopover from '@radix-ui/react-popover'
import { cn } from '@/lib/utils'

export function Popover({
  trigger,
  children,
  width = 'w-96',
  align = 'start',
}: {
  trigger: React.ReactNode
  children: React.ReactNode
  width?: string
  align?: 'start' | 'center' | 'end'
}) {
  return (
    <RadixPopover.Root>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            'z-[60] max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-overlay p-2 shadow-pop backdrop-blur-xl outline-none data-[state=open]:animate-pop-in',
            width,
          )}
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  )
}

/** Numeric/count table cell that opens a detail popover */
export function CellButton({
  children,
  disabled,
  className,
}: {
  children: React.ReactNode
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        'rounded-md px-1.5 py-0.5 text-[13px] tabular-nums outline-none transition-colors select-none',
        disabled
          ? 'text-ink-3'
          : 'text-accent hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent/60',
        className,
      )}
    >
      {children}
    </button>
  )
}
