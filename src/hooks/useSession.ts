import { useEffect, useState } from 'react'
import { supabase, backendMode } from '../lib/supabase'
import type { Session } from '@supabase/supabase-js'

export function useSession() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(backendMode === 'real')

  useEffect(() => {
    if (backendMode !== 'real' || !supabase) {
      setLoading(false)
      return
    }

    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      setSession(data.session)
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event: string, s: Session | null) => {
        setSession(s)
      },
    )

    return () => listener.subscription.unsubscribe()
  }, [])

  return { session, loading }
}
