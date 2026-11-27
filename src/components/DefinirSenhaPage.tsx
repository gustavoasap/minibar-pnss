import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { validarSenha, DICA_SENHA } from '../lib/validarSenha'
import { PasswordInput } from './PasswordInput'

// Tela de primeiro acesso (senha provisória) ou de redefinição por link de
// e-mail: a pessoa já está autenticada, mas precisa criar a própria senha.
export function DefinirSenhaPage({ onConcluido }: { onConcluido: () => void }) {
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSalvar() {
    setError(null)
    const erroSenha = validarSenha(senha)
    if (erroSenha) {
      setError(erroSenha)
      return
    }
    if (senha !== confirmacao) {
      setError('As senhas não conferem. Digite a confirmação de novo.')
      return
    }
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password: senha })
    // "same_password" significa que a senha já foi trocada numa tentativa anterior.
    if (error && error.code !== 'same_password') {
      setSaving(false)
      setError(error.message)
      return
    }
    // Limpa a marca "trocar senha" (que o usuário não consegue editar sozinho) e
    // renova a sessão para o app enxergar a mudança.
    const { data, error: erroFuncao } = await supabase.functions.invoke('pnss-convidar-vendedor', {
      body: { acao: 'concluir_troca_senha' },
    })
    if (erroFuncao || data?.error) {
      setSaving(false)
      setError('Senha salva, mas não foi possível concluir. Tente salvar de novo.')
      return
    }
    await supabase.auth.refreshSession()
    setSaving(false)
    history.replaceState(null, '', location.pathname)
    onConcluido()
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--page)] px-4 py-8">
      <div className="flex w-full max-w-3xl overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-warm">
        <div className="hidden w-64 shrink-0 items-center justify-center bg-[#eee9c3] sm:flex">
          <img
            src="/arte-tema.webp"
            loading="lazy"
            decoding="async"
            alt="Haverá maior alegria no céu por um só pecador que se arrepende — Lucas 15,7"
            className="h-full w-full object-contain"
          />
        </div>

        <div className="flex-1 p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-2.5">
            <img src="/logo-rosa.png" alt="O Importante é a Rosa!" className="h-11 w-11 object-contain" />
            <span className="leading-tight"><span className="block font-display text-xl font-medium uppercase tracking-wide text-brand-800">Minibar</span><span className="block text-xs text-stone-500">O Importante é a Rosa! · EJC PNSS</span></span>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-xs text-brand-700">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Primeiro acesso: crie a sua senha pessoal. É ela que você vai usar para entrar daqui pra frente.</span>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700">Nova senha</label>
              <PasswordInput value={senha} onChange={setSenha} autoFocus autoComplete="new-password" />
              <p className="mt-1.5 text-xs text-stone-400">{DICA_SENHA}</p>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700">Confirmar senha</label>
              <PasswordInput
                value={confirmacao}
                onChange={setConfirmacao}
                autoComplete="new-password"
                bloquearColar
                onKeyDown={(e) => e.key === 'Enter' && handleSalvar()}
              />
              <p className="mt-1.5 text-xs text-stone-400">Digite a mesma senha de novo (não é possível colar).</p>
            </div>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              onClick={handleSalvar}
              disabled={saving}
              className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar senha e entrar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
