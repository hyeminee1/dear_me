import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../../lib/supabaseClient.js'
import { AuthContext } from './authContext.js'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [authEvent, setAuthEvent] = useState('')
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured)
  const [initializationError, setInitializationError] = useState('')

  useEffect(() => {
    if (!supabase) {
      return undefined
    }

    let isMounted = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return

      setAuthEvent(event)
      setSession(nextSession)
      setIsLoading(false)
      setInitializationError('')
    })

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!isMounted) return

        if (error) {
          setInitializationError(error.message)
          setSession(null)
        } else {
          setSession(data.session)
        }

        setIsLoading(false)
      })
      .catch((error) => {
        if (!isMounted) return

        setInitializationError(
          error instanceof Error ? error.message : '로그인 상태를 확인하지 못했습니다.',
        )
        setIsLoading(false)
      })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  const value = {
    authEvent,
    initializationError,
    isConfigured: isSupabaseConfigured,
    isLoading,
    session,
    user: session?.user ?? null,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
