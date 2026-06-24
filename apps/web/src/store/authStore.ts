import { create } from 'zustand'
import { getToken, setToken as persistToken, clearToken as clearPersistedToken } from '../api/deviceToken'

interface AuthState {
  hasToken: boolean
  setToken: (token: string) => void
  clearToken: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  hasToken: getToken() !== null,
  setToken: (token) => {
    persistToken(token)
    set({ hasToken: true })
  },
  clearToken: () => {
    clearPersistedToken()
    set({ hasToken: false })
  },
}))
