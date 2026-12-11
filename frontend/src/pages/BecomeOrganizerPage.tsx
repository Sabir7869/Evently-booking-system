import { type FormEvent, useEffect, useState } from 'react'
import {
  AlertCircle,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  Send,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { useAuth } from '../hooks/useAuth'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import {
  fetchMyOrganizerApplications,
  submitOrganizerApplication,
} from '../services/organizerService'
import type { OrganizerApplication } from '../types/organizer'
import { formatEventDateTime } from '../utils/dateFormat'

function statusBadgeClass(status: string): string {
  if (status === 'APPROVED') {
    return 'bg-emerald-50 text-emerald-700'
  }
  if (status === 'REJECTED') {
    return 'bg-red-50 text-red-700'
  }
  return 'bg-amber-50 text-amber-800'
}

export function BecomeOrganizerPage() {
  const { user, refreshUser } = useAuth()

  const [applications, setApplications] = useState<OrganizerApplication[]>([])
  const [isLoading, setIsLoading] = useState(user?.role === 'USER')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)

  const [organizationName, setOrganizationName] = useState('')
  const [eventType, setEventType] = useState('')
  const [experienceDescription, setExperienceDescription] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (user?.role !== 'USER') {
      return
    }

    const controller = new AbortController()

    fetchMyOrganizerApplications(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setApplications(list)
          setIsLoading(false)
          const hasApproved = list.some((item) => item.status === 'APPROVED')
          if (hasApproved) {
            void refreshUser()
          }
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setLoadError(
            extractApiErrorMessage(
              error,
              'Failed to load your organizer application history.',
            ),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [user?.role, reloadCount, refreshUser])

  const handleRetry = () => {
    setIsLoading(true)
    setLoadError(null)
    setReloadCount((prev) => prev + 1)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitError(null)
    setSuccessMessage(null)

    const trimmedOrg = organizationName.trim()
    const trimmedType = eventType.trim()
    const trimmedExperience = experienceDescription.trim()

    if (!trimmedOrg || !trimmedType || !trimmedExperience) {
      setSubmitError('Please fill in all application fields.')
      return
    }

    setIsSubmitting(true)
    try {
      const created = await submitOrganizerApplication({
        organization_name: trimmedOrg,
        event_type: trimmedType,
        experience_description: trimmedExperience,
      })
      setApplications((prev) => [created, ...prev])
      setOrganizationName('')
      setEventType('')
      setExperienceDescription('')
      setSuccessMessage(
        'Your organizer application has been submitted and is pending administrator review.',
      )
    } catch (error) {
      setSubmitError(
        extractApiErrorMessage(
          error,
          'Unable to submit your application. Please try again.',
        ),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (user && user.role !== 'USER') {
    const targetPath = user.role === 'ADMIN' ? '/admin' : '/manage/events'
    const targetLabel =
      user.role === 'ADMIN' ? 'Go to Admin Dashboard' : 'Go to Manage Events'
    return (
      <PageContainer className="py-12">
        <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <BriefcaseBusiness className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Organizer applications are for regular user accounts
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account already has{' '}
            <span className="font-semibold text-slate-900">{user.role}</span>{' '}
            privileges.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to={targetPath}>
              <Button variant="primary">{targetLabel}</Button>
            </Link>
            <Link to="/events">
              <Button variant="outline">Explore Events</Button>
            </Link>
          </div>
        </div>
      </PageContainer>
    )
  }

  const pendingApplication = applications.find((item) => item.status === 'PENDING')

  return (
    <PageContainer className="space-y-8">
      <SectionHeading
        title="Become an Organizer"
        subtitle="Apply to host and manage your own ticketed events on Evently."
      />

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{successMessage}</span>
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <span>Loading your organizer application status...</span>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-xl border border-red-200 bg-red-50 p-8 text-center"
        >
          <AlertCircle className="h-6 w-6 text-red-600" aria-hidden="true" />
          <p className="text-sm text-red-700">{loadError}</p>
          <Button variant="outline" size="sm" onClick={handleRetry}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {pendingApplication ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 sm:p-8">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                    <Clock3 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-slate-900">
                        Application Under Review
                      </h2>
                      <span className="inline-flex rounded-md bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        {pendingApplication.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700">
                      You already have a pending organizer application. Once an
                      administrator reviews it, you will either gain organizer access
                      or be able to submit a new application.
                    </p>
                    <dl className="mt-4 space-y-2 rounded-lg border border-amber-200/80 bg-white p-4 text-sm">
                      <div>
                        <dt className="text-xs font-medium uppercase text-slate-500">
                          Organization Name
                        </dt>
                        <dd className="mt-0.5 font-medium text-slate-900">
                          {pendingApplication.organization_name}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase text-slate-500">
                          Event Type
                        </dt>
                        <dd className="mt-0.5 text-slate-700">
                          {pendingApplication.event_type}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase text-slate-500">
                          Submitted On
                        </dt>
                        <dd className="mt-0.5 text-slate-700">
                          {formatEventDateTime(pendingApplication.submitted_at)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
                <h2 className="text-lg font-semibold text-slate-900">
                  Organizer Application Form
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Tell our admin team about your organization and the events you plan
                  to host.
                </p>

                {submitError ? (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                      aria-hidden="true"
                    />
                    <span>{submitError}</span>
                  </div>
                ) : null}

                <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
                  <div>
                    <label
                      htmlFor="org-name"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Organization Name
                    </label>
                    <input
                      id="org-name"
                      type="text"
                      maxLength={255}
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      disabled={isSubmitting}
                      placeholder="Metro Live Collective"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="org-event-type"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Event Type
                    </label>
                    <input
                      id="org-event-type"
                      type="text"
                      list="organizer-event-types"
                      maxLength={100}
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value)}
                      disabled={isSubmitting}
                      placeholder="Music, Conferences, Workshops..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                    />
                    <datalist id="organizer-event-types">
                      <option value="Music" />
                      <option value="Conference" />
                      <option value="Workshop" />
                      <option value="Theater" />
                      <option value="Community" />
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="org-experience"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Experience / Description
                    </label>
                    <textarea
                      id="org-experience"
                      rows={4}
                      maxLength={4000}
                      value={experienceDescription}
                      onChange={(e) => setExperienceDescription(e.target.value)}
                      disabled={isSubmitting}
                      placeholder="Describe your event production experience and what kind of events you plan to run."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div className="flex justify-end border-t border-slate-100 pt-4">
                    <Button type="submit" variant="primary" disabled={isSubmitting}>
                      {isSubmitting ? (
                        <>
                          <LoaderCircle
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>Submit Application</span>
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-slate-900">
                Application History
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Track all organizer applications submitted from your account.
              </p>

              {applications.length === 0 ? (
                <div className="mt-5 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
                  You have not submitted any organizer applications yet.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {applications.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-lg border border-slate-200 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {item.organization_name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {item.event_type}
                          </p>
                        </div>
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(
                            item.status,
                          )}`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {item.experience_description}
                      </p>
                      <div className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-500">
                        <p>Submitted: {formatEventDateTime(item.submitted_at)}</p>
                        {item.reviewed_at ? (
                          <p>Reviewed: {formatEventDateTime(item.reviewed_at)}</p>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  )
}
