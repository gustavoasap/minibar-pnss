import { useMemo } from 'react'
import { useData } from '../context/DataProvider'
import type { Vendedor } from '../types'

// Vendedor ligado ao usuário logado (via auth_user_id), derivado da lista
// de vendedores já mantida pelo DataProvider — assim ele também atualiza
// sozinho se o administrador mudar as permissões durante o retiro.
export function useVendedorAtual(userId: string | null | undefined): Vendedor | null {
  const { vendedores } = useData()
  return useMemo(() => vendedores.find((v) => v.auth_user_id === userId) ?? null, [vendedores, userId])
}
