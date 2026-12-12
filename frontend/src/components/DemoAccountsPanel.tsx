import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ShieldCheck, Workflow } from 'lucide-react'

interface DemoAccount {
  role: 'USER' | 'ORGANIZER'
  email: string
  password: string
}

const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    role: 'USER',
    email: 'user@gmail.com',
    password: 'user@123',
  },
  {
    role: 'ORGANIZER',
    email: 'og@gmail.com',
    password: 'og@123',
  },
] as const

export function DemoAccountsPanel() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const resetTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current)
      }
    }
  }, [])

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current)
      }
      resetTimerRef.current = window.setTimeout(() => {
        setCopiedKey(null)
      }, 1600)
    } catch {
      // Clipboard API may be blocked in unsupported contexts; ignore cleanly.
    }
  }

  return (
    <section
      aria-label="Demo accounts and role overview"
      className="mx-auto mt-6 max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Demo Accounts</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Use these demonstration accounts to test user and organizer flows.
        </p>
      </div>

      <div className="space-y-3">
        {DEMO_ACCOUNTS.map((account) => {
          const rows = [
            {
              key: `${account.role}-email`,
              label: 'Email',
              value: account.email,
              ariaLabel: `Copy ${account.role} email`,
            },
            {
              key: `${account.role}-password`,
              label: 'Password',
              value: account.password,
              ariaLabel: `Copy ${account.role} password`,
            },
          ]

          return (
            <div
              key={account.role}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                  {account.role}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  Demo Account
                </span>
              </div>

              <div className="mt-2.5 space-y-2 text-xs">
                {rows.map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="text-slate-500">{row.label}: </span>
                      <code className="break-all font-mono font-medium text-slate-900">
                        {row.value}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(row.key, row.value)}
                      aria-label={row.ariaLabel}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    >
                      {copiedKey === row.key ? (
                        <>
                          <Check
                            className="h-3 w-3 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h3>Platform Administration</h3>
        </div>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
          <li>
            <strong>ADMIN</strong> can approve or reject organizer applications
            and promote approved applicants to <strong>ORGANIZER</strong>.
          </li>
          <li>
            View active organizers and revoke <strong>ORGANIZER</strong>{' '}
            permissions when required.
          </li>
          <li>
            Create, update, delete eligible events, add seats, and view attendees
            across all events.
          </li>
        </ul>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <Workflow className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h3>Organizer Workflow</h3>
        </div>
        <p className="mt-1.5 text-xs font-medium text-slate-800">
          USER → Submit Organizer Application → ADMIN Approval → ORGANIZER Access
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Organizers can create and manage their own events, while{' '}
          <strong>ADMIN</strong> retains control over all platform events and
          organizer permissions.
        </p>
      </div>
    </section>
  )
}
