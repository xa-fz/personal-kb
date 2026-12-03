import { createContext, useContext, useState } from 'react'

const NAME = 'username'

const AuthContext = createContext<{
  token: string
  username: string
  setToken: (token: string, username?: string) => void
} | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [username, setUsername] = useState(() => localStorage.getItem(NAME) ?? '')
  const token = username ? '1' : ''

  function setToken(next: string, name?: string) {
    if (!next) {
      localStorage.removeItem(NAME)
      setUsername('')
      return
    }
    if (name) {
      localStorage.setItem(NAME, name)
      setUsername(name)
    }
  }

  return <AuthContext.Provider value={{ token, username, setToken }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthProvider missing')
  return value
}
