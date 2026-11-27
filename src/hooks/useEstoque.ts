import { useData } from '../context/DataProvider'

// Estoque calculado em tempo real (estoque inicial - soma de vendas),
// compartilhado por todo o app via DataProvider (uma única busca + uma
// única assinatura realtime, em vez de uma por tela aberta).
export function useEstoque() {
  const { estoque, loading, refreshEstoque } = useData()
  return { data: estoque, loading, error: null, refresh: refreshEstoque }
}
