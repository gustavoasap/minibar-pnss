import { useState } from 'react'
import { Phone } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatTelefone } from '../lib/formatTelefone'
import { useData } from '../context/DataProvider'

// Primeiro acesso: o admin pode cadastrar o vendedor sem telefone, mas a
// própria pessoa precisa informá-lo antes de usar o app.
export function CompletarCadastroPage({ nome }: { nome: string }) {
  const { refreshVendedores } = useData()
  const [telefone, setTelefone] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSalvar() {
    setError(null)
    const digitos = telefone.replace(/\D/g, '')
    if (digitos.length < 10 || digitos.length > 11) {
      setError('Informe o telefone com DDD.')
      return
    }
    setSaving(true)
    const { error } = await supabase.rpc('salvar_meu_telefone', { p_telefone: telefone })
    if (error) {
      setSaving(false)
      setError(error.message)
      return
    }
    await refreshVendedores()
    setSaving(false)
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
              <Phone className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Bem-vindo(a), {nome.split(' ')[0]}! Para continuar, informe o seu telefone.</span>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700">Telefone</label>
              <input
                autoFocus
                value={telefone}
                onChange={(e) => setTelefone(formatTelefone(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleSalvar()}
                inputMode="numeric"
                placeholder="(00) 00000-0000"
                className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              onClick={handleSalvar}
              disabled={saving}
              className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Continuar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
