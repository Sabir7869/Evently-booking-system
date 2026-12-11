export type UserRole = 'USER' | 'ORGANIZER' | 'ADMIN' | (string & {})

export interface User {
  id: number
  name: string
  email: string
  role: UserRole
  created_at: string
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
}

export interface LoginPayload {
  email: string
  password: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
}
