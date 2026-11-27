import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'
import type { Equipe } from '../types'

export function useEquipes() {
  const { equipes, loading, refreshEquipes, refreshEncontreiros } = useData()

  async function create(nome: string): Promise<Equipe | null> {
    if (!supabase) return null
    const { data: row, error } = await supabase.from('equipes').insert({ nome }).select().single()
    if (error) return null
    await refreshEquipes()
    return row as Equipe
  }

  // Excluir equipe: os servos dela continuam cadastrados, só ficam sem equipe
  // (o banco faz isso sozinho: "on delete set null").
  async function remove(id: string): Promise<boolean> {
    if (!supabase) return false
    const { data: apagadas, error } = await supabase.from('equipes').delete().eq('id', id).select()
    if (error || (Array.isArray(apagadas) && apagadas.length === 0)) return false
    await Promise.all([refreshEquipes(), refreshEncontreiros()])
    return true
  }

  return { data: equipes, loading, error: null, refresh: refreshEquipes, create, remove }
}
