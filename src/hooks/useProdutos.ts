import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'

export interface ProdutoInput {
  fornecedor_id: string | null
  controla_estoque: boolean
  reajuste_valor?: number | null
  reajuste_em?: string | null
  nome: string
  estoque_inicial: number
  valor_compra: number
  valor_venda: number
}

export function useProdutos() {
  const { produtos, loading, refreshProdutos } = useData()

  async function refreshAmbos() {
    await refreshProdutos()
  }

  async function create(input: ProdutoInput) {
    if (!supabase) return false
    const { error } = await supabase.from('produtos').insert(input)
    if (error) return false
    await refreshAmbos()
    return true
  }

  async function update(id: string, input: ProdutoInput) {
    if (!supabase) return false
    const { error } = await supabase.from('produtos').update(input).eq('id', id)
    if (error) return false
    await refreshAmbos()
    return true
  }

  // Bloqueio de venda (só administrador; o banco também confere).
  async function definirBloqueio(id: string, bloqueado: boolean) {
    if (!supabase) return { ok: false, message: 'Sem conexão.' }
    const { data, error } = await supabase.from('produtos').update({ bloqueado }).eq('id', id).select()
    if (error) return { ok: false, message: error.message }
    if (Array.isArray(data) && data.length === 0) return { ok: false, message: 'Sem permissão.' }
    await refreshProdutos()
    return { ok: true }
  }

  async function definirFavorito(id: string, favorito: boolean) {
    if (!supabase) return { ok: false, message: 'Sem conexão.' }
    const { data, error } = await supabase.from('produtos').update({ favorito }).eq('id', id).select()
    if (error) return { ok: false, message: error.message }
    if (Array.isArray(data) && data.length === 0) return { ok: false, message: 'Sem permissão.' }
    await refreshProdutos()
    return { ok: true }
  }

  async function remove(id: string) {
    if (!supabase) return
    await supabase.from('produtos').delete().eq('id', id)
    await refreshAmbos()
  }

  async function createMany(inputs: ProdutoInput[]) {
    if (!supabase) return { ok: false, count: 0 }
    const { error } = await supabase.from('produtos').insert(inputs)
    if (error) return { ok: false, count: 0 }
    await refreshAmbos()
    return { ok: true, count: inputs.length }
  }

  return { data: produtos, loading, error: null, refresh: refreshAmbos, create, update, remove, createMany, definirBloqueio, definirFavorito }
}
