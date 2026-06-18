import { useEffect, useState } from 'react'
import { Eye, EyeOff, CheckCircle2, XCircle, Loader2, Trash2 } from 'lucide-react'
import { Drawer } from '@/components/ui/drawer'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { useAppStore } from '@/data/appStore'
import { clearAllCachedData, getSettings, saveSettings, DEFAULT_SETTINGS } from '@/data/db'
import { validateJira } from '@/api/jira'
import { validateGithub } from '@/api/github'
import type { AppSettings } from '@/types'

type ValidationState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'ok'; message: string }
  | { kind: 'error'; message: string }

function ValidationNote({ state }: { state: ValidationState }) {
  if (state.kind === 'idle') return null
  if (state.kind === 'checking') {
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-3">
        <Loader2 className="size-3 animate-spin" /> Checking connection…
      </p>
    )
  }
  const ok = state.kind === 'ok'
  return (
    <p
      className={`mt-1.5 flex items-center gap-1.5 text-[11px] ${ok ? 'text-positive' : 'text-negative'}`}
    >
      {ok ? <CheckCircle2 className="size-3 shrink-0" /> : <XCircle className="size-3 shrink-0" />}
      <span>{state.message}</span>
    </p>
  )
}

function TokenRow({
  value,
  onChange,
  onValidate,
  placeholder,
  validation,
}: {
  value: string
  onChange: (v: string) => void
  onValidate: () => void
  placeholder: string
  validation: ValidationState
}) {
  const [show, setShow] = useState(false)
  return (
    <div>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Input
            type={show ? 'text' : 'password'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck={false}
            className="pr-9 font-mono text-xs"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            title={show ? 'Hide token' : 'Show token'}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-ink-3 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
        </div>
        <Button size="md" onClick={onValidate} disabled={!value || validation.kind === 'checking'}>
          Validate
        </Button>
      </div>
      <ValidationNote state={validation} />
    </div>
  )
}

export function SettingsDrawer() {
  const open = useAppStore((s) => s.settingsOpen)
  const setOpen = useAppStore((s) => s.setSettingsOpen)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const [githubState, setGithubState] = useState<ValidationState>({ kind: 'idle' })
  const [jiraState, setJiraState] = useState<ValidationState>({ kind: 'idle' })
  const [cacheState, setCacheState] = useState<'idle' | 'confirm' | 'cleared'>('idle')

  useEffect(() => {
    if (!open) return
    setGithubState({ kind: 'idle' })
    setJiraState({ kind: 'idle' })
    setCacheState('idle')
    getSettings().then(
      (s) => {
        setSettings(s)
        setLoaded(true)
      },
      (e) => console.error('Failed to load settings:', e),
    )
  }, [open])

  const update = (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    if (loaded) saveSettings(next).catch((e) => console.error('Failed to save settings:', e))
  }

  const checkGithub = async () => {
    setGithubState({ kind: 'checking' })
    try {
      const { login } = await validateGithub({ token: settings.githubToken })
      setGithubState({ kind: 'ok', message: `Connected as ${login}.` })
    } catch (e) {
      setGithubState({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  const checkJira = async () => {
    setJiraState({ kind: 'checking' })
    try {
      const { displayName } = await validateJira({
        baseUrl: settings.jiraBaseUrl,
        token: settings.jiraToken,
      })
      setJiraState({ kind: 'ok', message: `Connected as ${displayName}.` })
    } catch (e) {
      setJiraState({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  const clearCache = async () => {
    if (cacheState !== 'confirm') {
      setCacheState('confirm')
      return
    }
    try {
      await clearAllCachedData()
      setCacheState('cleared')
    } catch (e) {
      console.error('Failed to clear cache:', e)
      setCacheState('idle')
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen} title="Settings" description="Connections & data">
      <div className="space-y-7 p-5">
        <section>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-ink-3 uppercase">
            API Tokens
          </h3>
          <p className="mb-4 text-[11px] leading-relaxed text-ink-3">
            Tokens are stored only in this browser and sent directly to each service.
          </p>
          <div className="space-y-5">
            <Field label="GitHub fine-grained token">
              <TokenRow
                value={settings.githubToken}
                onChange={(v) => update({ githubToken: v })}
                onValidate={checkGithub}
                placeholder="github_pat_…"
                validation={githubState}
              />
            </Field>
            <Field
              label="Jira base URL"
              hint="Your on-premise instance, e.g. https://jira.mycompany.com"
            >
              <Input
                type="url"
                value={settings.jiraBaseUrl}
                onChange={(e) => update({ jiraBaseUrl: e.target.value })}
                placeholder="https://jira.example.com"
                spellCheck={false}
              />
            </Field>
            <Field label="Jira API token (Bearer)">
              <TokenRow
                value={settings.jiraToken}
                onChange={(v) => update({ jiraToken: v })}
                onValidate={checkJira}
                placeholder="Personal access token"
                validation={jiraState}
              />
            </Field>
          </div>
        </section>

        <section className="border-t border-line-2 pt-6">
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-ink-3 uppercase">
            Cache Management
          </h3>
          <p className="mb-3 text-[11px] leading-relaxed text-ink-3">
            Removes every saved sprint and date-range snapshot plus cached search results. Teams,
            calendars, and tokens are kept. Data is re-fetched the next time you refresh a
            selection.
          </p>
          <div className="flex items-center gap-2">
            <Button variant="danger" onClick={clearCache} disabled={cacheState === 'cleared'}>
              <Trash2 className="size-3.5" />
              {cacheState === 'confirm' ? 'Click again to confirm' : 'Delete all cached data'}
            </Button>
            {cacheState === 'cleared' ? (
              <span className="flex items-center gap-1 text-[11px] text-positive">
                <CheckCircle2 className="size-3" /> Cache cleared
              </span>
            ) : null}
          </div>
        </section>
      </div>
    </Drawer>
  )
}
