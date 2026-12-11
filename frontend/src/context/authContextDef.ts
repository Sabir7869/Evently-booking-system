import { createContext } from 'react'
import type { LoginPayload, RegisterPayload, User } from '../types/auth'

export interface AuthContextValue {
  user: User | null
  isAuthenticated: boolean
  isInitializing: boolean
  login: (payload: LoginPayload) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  refreshUser: () => Promise<User | null>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
