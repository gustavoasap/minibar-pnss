import { useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'
import type { CompradorTipo, FormaPagamento } from '../types'

export interface PagamentoInput {
  comprador_tipo: CompradorTipo
  encontrista_id: string | null
  encontreiro_id: string | null
  valor: number
  forma: FormaPagamento
  vendedor_id: string | null
}

// Pagamentos (abatimentos na comanda). Mesma fonte única do DataProvider,
// atualizada pelo realtime em todos os aparelhos.
export function usePagamentos(filtro: { encontristaId?: string; encontreiroId?: string } = {}) {
  const { pagamentos, loading, refreshPagamentos, aplicarLocal, removerLocal } = useData()
  const { encontristaId, encontreiroId } = filtro

  const data = useMemo(() => {
    let rows = pagamentos
    if (encontristaId) rows = rows.filter((p) => p.encontrista_id === encontristaId)
    if (encontreiroId) rows = rows.filter((p) => p.encontreiro_id === encontreiroId)
    return rows
  }, [pagamentos, encontristaId, encontreiroId])

  async function create(input: PagamentoInput) {
    if (!supabase) return { ok: false, message: 'Sem conexão.' }
    const { data: rows, error } = await supabase.from('pagamentos').insert(input).select()
    if (error) return { ok: false, message: error.message }
    if (Array.isArray(rows) && rows.length > 0) aplicarLocal('pagamentos', rows)
    else await refreshPagamentos()
    return { ok: true }
  }

  // Correção de pagamento (o banco só permite para administrador).
  async function update(id: string, patch: { valor?: number; forma?: string }) {
    if (!supabase) return { ok: false, message: 'Sem conexão.' }
    const { data: rows, error } = await supabase.from('pagamentos').update(patch).eq('id', id).select()
    if (error) return { ok: false, message: error.message }
    if (Array.isArray(rows) && rows.length === 0) return { ok: false, message: 'Só o administrador pode editar pagamentos.' }
    if (Array.isArray(rows)) aplicarLocal('pagamentos', rows)
    else await refreshPagamentos()
    return { ok: true }
  }

  async function remove(id: string) {
    if (!supabase) return false
    const { error } = await supabase.from('pagamentos').delete().eq('id', id)
    if (error) return false
    removerLocal('pagamentos', [id])
    return true
  }

  return { data, loading, create, remove, update }
}
