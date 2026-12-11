import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  LoaderCircle,
  RefreshCw,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import {
  approveOrganizerApplication,
  fetchAdminOrganizerApplications,
  rejectOrganizerApplication,
} from '../services/organizerService'
import type {
  AdminOrganizerApplication,
  ApplicationStatus,
} from '../types/organizer'
import { formatEventDateTime } from '../utils/dateFormat'

type StatusFilter = 'ALL' | ApplicationStatus

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
]

function statusBadgeClass(status: string): string {
  if (status === 'APPROVED') {
    return 'bg-emerald-50 text-emerald-700'
  }
  if (status === 'REJECTED') {
    return 'bg-red-50 text-red-700'
  }
  return 'bg-amber-50 text-amber-800'
}

export function AdminApplicationsPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [applications, setApplications] = useState<AdminOrganizerApplication[]>(
    [],
  )
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)

  const [processingAppId, setProcessingAppId] = useState<number | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    const params =
      statusFilter === 'ALL'
        ? { skip: 0, limit: 100 }
        : { status: statusFilter, skip: 0, limit: 100 }

    fetchAdminOrganizerApplications(params, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setApplications(list)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(
              error,
              'Failed to load organizer applications.',
            ),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [statusFilter, reloadCount])

  const handleRefresh = () => {
    setIsLoading(true)
    setErrorMessage(null)
    setReloadCount((prev) => prev + 1)
  }

  const handleFilterChange = (nextFilter: StatusFilter) => {
    if (nextFilter === statusFilter) {
      return
    }
    setIsLoading(true)
    setErrorMessage(null)
    setStatusFilter(nextFilter)
  }

  const handleReview = async (
    application: AdminOrganizerApplication,
    decision: 'approve' | 'reject',
  ) => {
    if (processingAppId !== null) {
      return
    }

    setActionError(null)
    setActionSuccess(null)
    setProcessingAppId(application.id)

    try {
      const updated =
        decision === 'approve'
          ? await approveOrganizerApplication(application.id)
          : await rejectOrganizerApplication(application.id)

      setActionSuccess(
        decision === 'approve'
          ? `Approved ${updated.applicant_name} (${updated.organization_name}) as an organizer.`
          : `Rejected organizer application for ${updated.applicant_name}.`,
      )
      setReloadCount((prev) => prev + 1)
    } catch (error) {
      setActionError(
        extractApiErrorMessage(
          error,
          `Failed to ${decision} organizer application.`,
        ),
      )
      setReloadCount((prev) => prev + 1)
    } finally {
      setProcessingAppId(null)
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
          to="/admin/organizers"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
        >
          Manage Organizers →
        </Link>
      </div>

      <SectionHeading
        title="Organizer Applications"
        subtitle="Review requests from users applying to host events on Evently."
        action={
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter applications by status">
        {FILTER_OPTIONS.map((option) => {
          const isActive = statusFilter === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleFilterChange(option.value)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>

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
          <span>Loading organizer applications...</span>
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
      ) : applications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            No organizer applications found
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {statusFilter === 'ALL'
              ? 'No users have applied to become organizers yet.'
              : `There are currently no ${statusFilter.toLowerCase()} organizer applications.`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const isPending = app.status === 'PENDING'
            const isProcessing = processingAppId === app.id
            const isAnyProcessing = processingAppId !== null

            return (
              <article
                key={app.id}
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">
                        {app.applicant_name}
                      </h2>
                      <span
                        className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(
                          app.status,
                        )}`}
                      >
                        {app.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">{app.applicant_email}</p>
                  </div>

                  {isPending ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isAnyProcessing}
                        onClick={() => handleReview(app, 'approve')}
                      >
                        {isProcessing ? (
                          <LoaderCircle
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Approve</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isAnyProcessing}
                        onClick={() => handleReview(app, 'reject')}
                        className="border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </Button>
                    </div>
                  ) : null}
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Organization
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {app.organization_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Event Type
                    </dt>
                    <dd className="mt-0.5 text-slate-700">{app.event_type}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Submitted
                    </dt>
                    <dd className="mt-0.5 text-slate-700">
                      {formatEventDateTime(app.submitted_at)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 rounded-lg bg-slate-50 p-3.5 text-sm text-slate-700">
                  <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">
                    Experience / Description
                  </span>
                  <p className="mt-1 whitespace-pre-line leading-relaxed">
                    {app.experience_description}
                  </p>
                </div>

                {app.reviewed_at ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Reviewed on {formatEventDateTime(app.reviewed_at)}
                  </p>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </PageContainer>
  )
}
