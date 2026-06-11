import { forwardRef, type InputHTMLAttributes } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          'h-8 w-full rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink shadow-card outline-none transition-shadow placeholder:text-ink-3 focus:border-accent/50 focus:ring-2 focus:ring-accent/30 disabled:opacity-50',
          className,
        )}
        {...props}
      />
    )
  },
)

export function SearchInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
      <Input type="search" className="pl-8" {...props} />
    </div>
  )
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <div className="mb-1.5 text-xs font-medium text-ink-2">{label}</div>
      {children}
      {hint ? <div className="mt-1 text-[11px] text-ink-3">{hint}</div> : null}
    </label>
  )
}
