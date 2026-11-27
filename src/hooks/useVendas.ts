import { useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'
import type { CompradorTipo, Venda } from '../types'

export interface VendaInput {
  periodo_id: string | null
  vendedor_id: string | null
  produto_id: string
  quantidade: number
  valor_unitario: number
  custo_unitario: number
  comprador_tipo: CompradorTipo
  encontrista_id: string | null
  encontreiro_id: string | null
}

export interface VendasFiltro {
  encontristaId?: string
  encontreiroId?: string
  periodoId?: string
  limit?: number
}

// Deriva a lista filtrada a partir do dataset único de vendas mantido pelo
// DataProvider, em vez de cada tela/comanda aberta fazer sua própria consulta
// (com join pesado) e sua própria assinatura realtime.
export function useVendas(filtro: VendasFiltro = {}) {
  const { vendas, loading, refreshVendas, aplicarLocal, removerLocal } = useData()
  const { encontristaId, encontreiroId, periodoId, limit } = filtro

  const data = useMemo(() => {
    let rows = vendas
    if (encontristaId) rows = rows.filter((v) => v.encontrista_id === encontristaId)
    if (encontreiroId) rows = rows.filter((v) => v.encontreiro_id === encontreiroId)
    if (periodoId) rows = rows.filter((v) => v.periodo_id === periodoId)
    if (limit) rows = rows.slice(0, limit)
    return rows
  }, [vendas, encontristaId, encontreiroId, periodoId, limit])

  async function refresh() {
    await refreshVendas()
  }

  async function createMany(itens: VendaInput[]) {
    if (!supabase) return { ok: false }
    const { data: rows, error } = await supabase.from('vendas').insert(itens).select()
    // O banco agora recusa (com uma mensagem específica) vender mais do que
    // há em estoque ou passar do limite de requisições — repassamos essa
    // mensagem em vez de um erro genérico.
    if (error) return { ok: false, message: error.message }
    // Aplica na hora as linhas gravadas (sem rebaixar todas as vendas); os
    // outros aparelhos recebem pelo realtime.
    if (Array.isArray(rows) && rows.length > 0) aplicarLocal('vendas', rows)
    else await refresh()
    return { ok: true }
  }

  // Exclusão de venda: o banco só permite para administrador (policy delete_admin).
  async function remove(id: string): Promise<boolean> {
    if (!supabase) return false
    const { data: apagadas, error } = await supabase.from('vendas').delete().eq('id', id).select()
    // Sem permissão o banco não dá erro, só não apaga nada (lista vazia).
    if (error || (Array.isArray(apagadas) && apagadas.length === 0)) return false
    removerLocal('vendas', [id])
    return true
  }

  // Edição de venda (o banco só permite para administrador: policy update_admin).
  async function update(id: string, patch: Partial<VendaInput>): Promise<{ ok: boolean; message?: string }> {
    if (!supabase) return { ok: false, message: 'Sem conexão.' }
    const { data: rows, error } = await supabase.from('vendas').update(patch).eq('id', id).select()
    if (error) return { ok: false, message: error.message }
    if (Array.isArray(rows) && rows.length === 0) return { ok: false, message: 'Só o administrador pode editar vendas.' }
    if (Array.isArray(rows)) aplicarLocal('vendas', rows)
    else await refresh()
    return { ok: true }
  }

  return { data, loading, error: null, refresh, createMany, remove, update }
}

export type { Venda }
