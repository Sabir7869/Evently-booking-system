export type ApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface OrganizerApplicationCreatePayload {
  organization_name: string
  event_type: string
  experience_description: string
}

export interface OrganizerApplication {
  id: number
  user_id: number
  organization_name: string
  event_type: string
  experience_description: string
  status: ApplicationStatus | (string & {})
  submitted_at: string
  reviewed_at: string | null
  reviewed_by: number | null
}

export interface AdminOrganizerApplication extends OrganizerApplication {
  applicant_name: string
  applicant_email: string
}

export interface OrganizerSummary {
  id: number
  name: string
  email: string
  role: string
  created_at: string
  organization_name: string | null
  event_type: string | null
  approved_at: string | null
}

export interface OrganizerRevokeResponse {
  id: number
  name: string
  email: string
  role: string
  message: string
}
