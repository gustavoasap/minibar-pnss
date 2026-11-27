import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'

export interface ParticipanteInput {
  nome_completo: string
  telefone: string | null
  circulo_id: string | null
}

export function useParticipantes() {
  const { participantes, loading, refreshParticipantes } = useData()

  async function create(input: ParticipanteInput) {
    if (!supabase) return false
    const { error } = await supabase.from('participantes').insert(input)
    if (error) return false
    await refreshParticipantes()
    return true
  }

  async function update(id: string, input: ParticipanteInput) {
    if (!supabase) return false
    const { error } = await supabase.from('participantes').update(input).eq('id', id)
    if (error) return false
    await refreshParticipantes()
    return true
  }

  async function remove(id: string) {
    if (!supabase) return
    await supabase.from('participantes').delete().eq('id', id)
    await refreshParticipantes()
  }

  async function createMany(inputs: ParticipanteInput[]) {
    if (!supabase) return { ok: false, count: 0 }
    const { error } = await supabase.from('participantes').insert(inputs)
    if (error) return { ok: false, count: 0 }
    await refreshParticipantes()
    return { ok: true, count: inputs.length }
  }

  return { data: participantes, loading, error: null, refresh: refreshParticipantes, create, update, remove, createMany }
}
