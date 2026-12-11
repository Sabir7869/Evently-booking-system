import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  UserMinus,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import {
  fetchAdminOrganizers,
  revokeOrganizer,
} from '../services/organizerService'
import type { OrganizerSummary } from '../types/organizer'
import { formatEventDateTime } from '../utils/dateFormat'

export function AdminOrganizersPage() {
  const [organizers, setOrganizers] = useState<OrganizerSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)

  const [confirmingUserId, setConfirmingUserId] = useState<number | null>(null)
  const [revokingUserId, setRevokingUserId] = useState<number | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    fetchAdminOrganizers({ skip: 0, limit: 100 }, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setOrganizers(list)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(error, 'Failed to load organizers.'),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [reloadCount])

  const handleRefresh = () => {
    setIsLoading(true)
    setErrorMessage(null)
    setReloadCount((prev) => prev + 1)
  }

  const handleConfirmRevoke = async (organizer: OrganizerSummary) => {
    if (revokingUserId !== null) {
      return
    }

    setActionError(null)
    setActionSuccess(null)
    setRevokingUserId(organizer.id)

    try {
      const response = await revokeOrganizer(organizer.id)
      setConfirmingUserId(null)
      setActionSuccess(
        `${response.message} for ${response.name} (${response.email}). Existing events and bookings remain intact.`,
      )
      setReloadCount((prev) => prev + 1)
    } catch (error) {
      setActionError(
        extractApiErrorMessage(error, 'Failed to revoke organizer privileges.'),
      )
      setConfirmingUserId(null)
    } finally {
      setRevokingUserId(null)
    }
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Admin Dashboard</span>
        </Link>
        <Link
          to="/admin/applications"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
        >
          Review Applications →
        </Link>
      </div>

      <SectionHeading
        title="Organizer Management"
        subtitle="View active event organizers and revoke organizer privileges when needed."
        action={
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        }
      />

      {actionSuccess ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle
              className="h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-medium text-red-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <span>Loading organizers...</span>
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-xl border border-red-200 bg-red-50 p-8 text-center"
        >
          <AlertCircle className="h-6 w-6 text-red-600" aria-hidden="true" />
          <p className="text-sm text-red-700">{errorMessage}</p>
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            Retry
          </Button>
        </div>
      ) : organizers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            No active organizers yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Approved applicants from the Organizer Applications queue will appear
            here.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Organizer</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Organization</th>
                    <th className="px-4 py-3">Event Type</th>
                    <th className="px-4 py-3">Approved</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {organizers.map((org) => {
                    const isConfirming = confirmingUserId === org.id
                    const isRevoking = revokingUserId === org.id
                    return (
                      <tr key={org.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          {org.name}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">{org.email}</td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {org.organization_name ?? '—'}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {org.event_type ?? '—'}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {org.approved_at
                            ? formatEventDateTime(org.approved_at)
                            : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-800">
                              <span>Revoke organizer role?</span>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={isRevoking}
                                onClick={() => handleConfirmRevoke(org)}
                                className="bg-red-600 hover:bg-red-700"
                              >
                                {isRevoking ? 'Revoking...' : 'Confirm Revoke'}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isRevoking}
                                onClick={() => setConfirmingUserId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={revokingUserId !== null}
                              onClick={() => {
                                setActionError(null)
                                setConfirmingUserId(org.id)
                              }}
                              className="border-red-200 text-red-700 hover:bg-red-50"
                            >
                              <UserMinus
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Revoke</span>
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="space-y-4 md:hidden">
            {organizers.map((org) => {
              const isConfirming = confirmingUserId === org.id
              const isRevoking = revokingUserId === org.id
              return (
                <article
                  key={org.id}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        {org.name}
                      </h3>
                      <p className="text-xs text-slate-600">{org.email}</p>
                    </div>
                    <span className="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                      {org.role}
                    </span>
                  </div>

                  <dl className="mt-3 space-y-1 text-sm text-slate-600">
                    <div>
                      <span className="font-medium text-slate-700">
                        Organization:{' '}
                      </span>
                      <span>{org.organization_name ?? '—'}</span>
                    </div>
                    <div>
                      <span className="font-medium text-slate-700">
                        Event Type:{' '}
                      </span>
                      <span>{org.event_type ?? '—'}</span>
                    </div>
                    {org.approved_at ? (
                      <div className="text-xs text-slate-500">
                        Approved {formatEventDateTime(org.approved_at)}
                      </div>
                    ) : null}
                  </dl>

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    {isConfirming ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        <span>Revoke organizer privileges for {org.name}?</span>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isRevoking}
                          onClick={() => handleConfirmRevoke(org)}
                          className="bg-red-600 hover:bg-red-700"
                        >
                          {isRevoking ? 'Revoking...' : 'Confirm Revoke'}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isRevoking}
                          onClick={() => setConfirmingUserId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={revokingUserId !== null}
                        onClick={() => {
                          setActionError(null)
                          setConfirmingUserId(org.id)
                        }}
                        className="border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Revoke Organizer</span>
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}
    </PageContainer>
  )
}
