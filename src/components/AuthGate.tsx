import { useState, type ReactNode } from 'react'
import { backendMode, chegouPorLinkDeSenha } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { AuthPage } from './AuthPage'
import { DefinirSenhaPage } from './DefinirSenhaPage'

interface AuthGateProps {
  children: (session: { userId: string | null }) => ReactNode
}

export function AuthGate({ children }: AuthGateProps) {
  const { session, loading } = useSession()
  const [senhaPendente, setSenhaPendente] = useState(chegouPorLinkDeSenha)

  // No modo de teste local não existe login de verdade — entra direto.
  if (backendMode !== 'real') return <>{children({ userId: null })}</>

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-sand-50">
        <p className="text-sm text-stone-400">Carregando...</p>
      </div>
    )
  }

  if (!session) return <AuthPage />

  // Senha provisória: o admin marca a conta (app_metadata) e o usuário só segue
  // depois de criar a própria senha. Também vale para quem veio por link de e-mail.
  if (senhaPendente || session.user.app_metadata?.trocar_senha === true) {
    return <DefinirSenhaPage onConcluido={() => setSenhaPendente(false)} />
  }

  return <>{children({ userId: session.user.id })}</>
}
