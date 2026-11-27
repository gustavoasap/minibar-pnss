import { backendMode } from '../lib/supabase'
import { useSession } from './useSession'
import { useVendedorAtual } from './useVendedorAtual'
import type { Vendedor } from '../types'

export interface Permissoes {
  loading: boolean
  vendedor: Vendedor | null
  isAdmin: boolean
  podeCadastrarProduto: boolean
  podeCadastrarParticipante: boolean
  podeCadastrarEncontreiro: boolean
  podeRegistrarVenda: boolean
  podeVerRelatorios: boolean
}

// No modo de teste local não existe login de verdade nem outros vendedores
// disputando permissões — libera tudo pra facilitar a validação do app.
const PERMISSOES_MODO_TESTE: Permissoes = {
  loading: false,
  vendedor: null,
  isAdmin: true,
  podeCadastrarProduto: true,
  podeCadastrarParticipante: true,
  podeCadastrarEncontreiro: true,
  podeRegistrarVenda: true,
  podeVerRelatorios: true,
}

export function usePermissoes(): Permissoes {
  const { session } = useSession()
  const vendedor = useVendedorAtual(backendMode === 'real' ? session?.user.id ?? null : null)

  if (backendMode !== 'real') return PERMISSOES_MODO_TESTE

  return {
    loading: !vendedor,
    vendedor,
    isAdmin: vendedor?.is_admin ?? false,
    podeCadastrarProduto: Boolean(vendedor?.is_admin || vendedor?.pode_cadastrar_produto),
    podeCadastrarParticipante: Boolean(vendedor?.is_admin || vendedor?.pode_cadastrar_participante),
    podeCadastrarEncontreiro: Boolean(vendedor?.is_admin || vendedor?.pode_cadastrar_encontreiro),
    podeRegistrarVenda: Boolean(vendedor?.is_admin || vendedor?.pode_registrar_venda),
    podeVerRelatorios: Boolean(vendedor?.is_admin || vendedor?.pode_ver_relatorios),
  }
}
