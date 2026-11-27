import type { Venda } from '../types'

// Datas do retiro (EJC PNSS Itabira): os períodos de venda são de sábado e domingo.
export const DIAS_RETIRO: Record<string, string> = {
  Sábado: '28/11',
  Domingo: '29/11',
}

/** "Sábado - Almoço" -> "Almoço" */
export function periodoCurto(nome?: string | null): string {
  if (!nome) return ''
  const partes = nome.split(' - ')
  return partes.length > 1 ? partes.slice(1).join(' - ') : nome
}

/** Data da venda: pelo período (sábado 28/11, domingo 29/11) ou, sem período, pelo dia em que foi registrada. */
export function dataDaVenda(v: Pick<Venda, 'created_at'> & { periodos?: { nome: string } | null }): string {
  const dia = v.periodos?.nome?.split(' - ')[0]?.trim()
  if (dia && DIAS_RETIRO[dia]) return DIAS_RETIRO[dia]
  return new Date(v.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
