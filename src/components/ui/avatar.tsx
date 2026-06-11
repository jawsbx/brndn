import { useState } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { cn, githubAvatarUrl } from '@/lib/utils'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
}

export function Avatar({
  githubId,
  name,
  size = 'md',
  className,
}: {
  githubId?: string
  name: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const dims = size === 'sm' ? 'size-5 text-[8px]' : size === 'lg' ? 'size-9 text-xs' : 'size-6.5 text-[9px]'
  const img = githubId && !failed
  return (
    <Tooltip.Root delayDuration={150}>
      <Tooltip.Trigger asChild>
        <span
          className={cn(
            'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-3 font-semibold text-ink-2 ring-1 ring-line',
            dims,
            className,
          )}
        >
          {img ? (
            <img
              src={githubAvatarUrl(githubId)}
              alt={name}
              className="size-full object-cover"
              loading="lazy"
              onError={() => setFailed(true)}
            />
          ) : (
            initials(name || githubId || '?')
          )}
        </span>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="z-[60] rounded-md bg-ink px-2 py-1 text-[11px] font-medium text-canvas shadow-pop data-[state=delayed-open]:animate-pop-in"
        >
          {name || githubId}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function AvatarStack({
  people,
  max = 4,
  size = 'sm',
}: {
  people: Array<{ githubId?: string; name: string; dimmed?: boolean }>
  max?: number
  size?: 'sm' | 'md'
}) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <span className="inline-flex items-center -space-x-1.5">
      {shown.map((p, i) => (
        <Avatar
          key={`${p.githubId ?? p.name}-${i}`}
          githubId={p.githubId}
          name={p.name}
          size={size}
          className={cn('ring-2 ring-surface', p.dimmed && 'opacity-40 grayscale')}
        />
      ))}
      {extra > 0 ? (
        <span className="inline-flex size-5 items-center justify-center rounded-full bg-surface-3 text-[9px] font-semibold text-ink-2 ring-2 ring-surface">
          +{extra}
        </span>
      ) : null}
    </span>
  )
}
