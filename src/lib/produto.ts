import type { Produto } from '../types'

// Produto sem controle de estoque (bebidas, alimentos comprados no mercado):
// vende sem limite, sem fornecedor e sem custo. Registros antigos sem a
// coluna contam como "controla estoque".
export function semControleEstoque(p: Pick<Produto, 'controla_estoque'> | undefined | null): boolean {
  return p?.controla_estoque === false
}

// Preço que vale AGORA: se houver reajuste programado e o horário já chegou,
// vale o novo preço. As vendas já feitas guardam o preço da época (o banco
// copia o valor no momento da venda), então relatórios antigos não mudam.
export function precoAtual(
  p: Pick<Produto, 'valor_venda' | 'reajuste_valor' | 'reajuste_em'>,
  agora: number = Date.now(),
): number {
  if (p.reajuste_em && p.reajuste_valor != null && agora >= new Date(p.reajuste_em).getTime()) {
    return Number(p.reajuste_valor)
  }
  return Number(p.valor_venda)
}

export function reajustePendente(p: Pick<Produto, 'reajuste_valor' | 'reajuste_em'>, agora: number = Date.now()): boolean {
  return !!p.reajuste_em && p.reajuste_valor != null && agora < new Date(p.reajuste_em).getTime()
}
