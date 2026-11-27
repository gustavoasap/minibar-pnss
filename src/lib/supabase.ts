import { createClient } from '@supabase/supabase-js'
import { fakeSupabase } from './fakeSupabase'

const TEST_MODE_KEY = 'retiro-vendas:modo-teste'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// Quem chega por um link de convite ou de redefinição de senha (enviado por
// e-mail) precisa definir a própria senha. Lemos isso aqui, antes de o cliente
// do Supabase consumir e limpar o #hash da URL.
export const chegouPorLinkDeSenha = /[#&?]type=(invite|recovery)\b/.test(location.hash + location.search)

const realConfigured = Boolean(url && anonKey)
const testModeEnabled = !realConfigured && localStorage.getItem(TEST_MODE_KEY) === '1'

export const backendMode: 'real' | 'test' | 'unconfigured' = realConfigured
  ? 'real'
  : testModeEnabled
    ? 'test'
    : 'unconfigured'

export const supabaseConfigured = backendMode !== 'unconfigured'

export const supabase: any = realConfigured
  ? createClient(url as string, anonKey as string, { db: { schema: 'pnss' } })
  : testModeEnabled
    ? fakeSupabase
    : null

export function ativarModoTeste() {
  localStorage.setItem(TEST_MODE_KEY, '1')
  location.reload()
}

export function sairDoModoTeste() {
  localStorage.removeItem(TEST_MODE_KEY)
  location.reload()
}

export async function sairDaConta() {
  if (backendMode === 'real' && supabase) {
    await supabase.auth.signOut()
  }
}
