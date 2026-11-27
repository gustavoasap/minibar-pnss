import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'
import type { Periodo } from '../types'

export interface PeriodoInput {
  nome: string
  ordem: number
}

export function usePeriodos() {
  const { periodos, loading, refreshPeriodos } = useData()

  async function create(input: PeriodoInput) {
    if (!supabase) return null
    const { data: row, error } = await supabase.from('periodos').insert(input).select().single()
    if (error) return null
    await refreshPeriodos()
    return row as Periodo
  }

  async function remove(id: string) {
    if (!supabase) return
    await supabase.from('periodos').delete().eq('id', id)
    await refreshPeriodos()
  }

  return { data: periodos, loading, error: null, refresh: refreshPeriodos, create, remove }
}
