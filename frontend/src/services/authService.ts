import type {
  LoginPayload,
  RegisterPayload,
  TokenResponse,
  User,
} from '../types/auth'
import { apiClient, clearStoredToken, setStoredToken } from './api'

export async function registerUser(payload: RegisterPayload): Promise<User> {
  const { data } = await apiClient.post<User>('/auth/register', payload)
  return data
}

export async function loginUser(payload: LoginPayload): Promise<TokenResponse> {
  const { data } = await apiClient.post<TokenResponse>('/auth/login', payload)
  setStoredToken(data.access_token)
  return data
}

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<User>('/auth/me')
  return data
}

export function logoutUser(): void {
  clearStoredToken()
}
