import { supabase } from '../lib/supabase'
import { useData } from '../context/DataProvider'
import type { Fornecedor } from '../types'

export function useFornecedores() {
  const { fornecedores, loading, refreshFornecedores } = useData()

  // CNPJ é obrigatório (validado na tela e exigido no banco).
  async function create(nome: string, cnpj: string | null): Promise<Fornecedor | null> {
    if (!supabase) return null
    const { data: row, error } = await supabase.from('fornecedores').insert({ nome, cnpj }).select().single()
    if (error) return null
    await refreshFornecedores()
    return row as Fornecedor
  }

  async function remove(id: string) {
    if (!supabase) return
    await supabase.from('fornecedores').delete().eq('id', id)
    await refreshFornecedores()
  }

  return { data: fornecedores, loading, error: null, refresh: refreshFornecedores, create, remove }
}
