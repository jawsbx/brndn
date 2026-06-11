import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

const variants: Record<Variant, string> = {
  primary:
    'bg-accent text-white shadow-card hover:brightness-110 active:brightness-95 disabled:opacity-40',
  secondary:
    'bg-surface text-ink border border-line shadow-card hover:bg-surface-2 active:bg-surface-3 disabled:opacity-40',
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink active:bg-surface-3 disabled:opacity-40',
  danger:
    'bg-negative-soft text-negative hover:brightness-105 active:brightness-95 disabled:opacity-40',
}

const sizes: Record<Size, string> = {
  sm: 'h-6.5 px-2.5 text-xs rounded-md gap-1',
  md: 'h-8 px-3.5 text-[13px] rounded-lg gap-1.5',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex select-none items-center justify-center font-medium transition-[background,filter] duration-100 outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  )
})
