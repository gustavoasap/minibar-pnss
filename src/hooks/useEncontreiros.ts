import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'

export interface EncontreiroInput {
  nome_completo: string
  telefone: string | null
  equipe_id: string | null
}

export function useEncontreiros() {
  const { encontreiros, loading, refreshEncontreiros } = useData()

  async function create(input: EncontreiroInput) {
    if (!supabase) return false
    const { error } = await supabase.from('encontreiros').insert(input)
    if (error) return false
    await refreshEncontreiros()
    return true
  }

  async function update(id: string, input: EncontreiroInput) {
    if (!supabase) return false
    const { error } = await supabase.from('encontreiros').update(input).eq('id', id)
    if (error) return false
    await refreshEncontreiros()
    return true
  }

  async function remove(id: string) {
    if (!supabase) return
    await supabase.from('encontreiros').delete().eq('id', id)
    await refreshEncontreiros()
  }

  async function createMany(inputs: EncontreiroInput[]) {
    if (!supabase) return { ok: false, count: 0 }
    const { error } = await supabase.from('encontreiros').insert(inputs)
    if (error) return { ok: false, count: 0 }
    await refreshEncontreiros()
    return { ok: true, count: inputs.length }
  }

  return { data: encontreiros, loading, error: null, refresh: refreshEncontreiros, create, update, remove, createMany }
}
