import type {
  AdminOrganizerApplication,
  ApplicationStatus,
  OrganizerApplication,
  OrganizerApplicationCreatePayload,
  OrganizerRevokeResponse,
  OrganizerSummary,
} from '../types/organizer'
import { apiClient } from './api'

export async function submitOrganizerApplication(
  payload: OrganizerApplicationCreatePayload,
): Promise<OrganizerApplication> {
  const { data } = await apiClient.post<OrganizerApplication>(
    '/organizer-applications',
    payload,
  )
  return data
}

export async function fetchMyOrganizerApplications(
  signal?: AbortSignal,
): Promise<OrganizerApplication[]> {
  const { data } = await apiClient.get<OrganizerApplication[]>(
    '/organizer-applications/my',
    { signal },
  )
  return data
}

export async function fetchAdminOrganizerApplications(
  params?: { status?: ApplicationStatus; skip?: number; limit?: number },
  signal?: AbortSignal,
): Promise<AdminOrganizerApplication[]> {
  const { data } = await apiClient.get<AdminOrganizerApplication[]>(
    '/admin/organizer-applications',
    { params, signal },
  )
  return data
}

export async function approveOrganizerApplication(
  applicationId: number,
): Promise<AdminOrganizerApplication> {
  const { data } = await apiClient.post<AdminOrganizerApplication>(
    `/admin/organizer-applications/${applicationId}/approve`,
  )
  return data
}

export async function rejectOrganizerApplication(
  applicationId: number,
): Promise<AdminOrganizerApplication> {
  const { data } = await apiClient.post<AdminOrganizerApplication>(
    `/admin/organizer-applications/${applicationId}/reject`,
  )
  return data
}

export async function fetchAdminOrganizers(
  params?: { skip?: number; limit?: number },
  signal?: AbortSignal,
): Promise<OrganizerSummary[]> {
  const { data } = await apiClient.get<OrganizerSummary[]>('/admin/organizers', {
    params,
    signal,
  })
  return data
}

export async function revokeOrganizer(
  userId: number,
): Promise<OrganizerRevokeResponse> {
  const { data } = await apiClient.post<OrganizerRevokeResponse>(
    `/admin/organizers/${userId}/revoke`,
  )
  return data
}
