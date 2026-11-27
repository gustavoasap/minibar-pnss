import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'

export interface VendedorInput {
  nome: string
  telefone: string | null
  email?: string | null
}

export function useVendedores() {
  const { vendedores, loading, refreshVendedores } = useData()

  async function create(input: VendedorInput) {
    if (!supabase) return false
    const { error } = await supabase.from('vendedores').insert(input)
    if (error) return false
    await refreshVendedores()
    return true
  }

  async function update(id: string, input: VendedorInput) {
    if (!supabase) return false
    const { error } = await supabase.from('vendedores').update(input).eq('id', id)
    if (error) return false
    await refreshVendedores()
    return true
  }

  async function remove(id: string) {
    if (!supabase) return
    await supabase.from('vendedores').delete().eq('id', id)
    await refreshVendedores()
  }

  async function createMany(inputs: VendedorInput[]) {
    if (!supabase) return { ok: false, count: 0 }
    const { error } = await supabase.from('vendedores').insert(inputs)
    if (error) return { ok: false, count: 0 }
    await refreshVendedores()
    return { ok: true, count: inputs.length }
  }

  async function setPermissoes(id: string, permissoes: Record<string, boolean>) {
    if (!supabase) return false
    const { error } = await supabase.from('vendedores').update(permissoes).eq('id', id)
    if (error) return false
    await refreshVendedores()
    return true
  }

  return { data: vendedores, loading, error: null, refresh: refreshVendedores, create, update, remove, createMany, setPermissoes }
}
