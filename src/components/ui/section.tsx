import { cn } from '@/lib/utils'

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title?: string
  subtitle?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('rounded-card border border-line bg-surface p-4 shadow-card', className)}>
      {title ? (
        <header className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold tracking-[-0.01em]">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p> : null}
          </div>
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  )
}

export function StatTile({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: React.ReactNode
  detail?: string
  tone?: 'positive' | 'caution' | 'negative'
}) {
  return (
    <div className="rounded-xl border border-line-2 bg-surface-2/50 px-3.5 py-3">
      <div className="text-[11px] font-medium text-ink-3">{label}</div>
      <div
        className={cn(
          'mt-1 text-xl font-semibold tracking-[-0.02em] tabular-nums',
          tone === 'positive' && 'text-positive',
          tone === 'caution' && 'text-caution',
          tone === 'negative' && 'text-negative',
        )}
      >
        {value}
      </div>
      {detail ? <div className="mt-0.5 text-[11px] text-ink-3">{detail}</div> : null}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon?: React.ReactNode
  title: string
  message?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      {icon ? <div className="mb-1 text-ink-3 [&>svg]:size-8 [&>svg]:stroke-[1.5]">{icon}</div> : null}
      <h3 className="text-sm font-semibold">{title}</h3>
      {message ? <p className="max-w-sm text-xs leading-relaxed text-ink-3">{message}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
