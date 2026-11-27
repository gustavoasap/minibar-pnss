export interface Circulo {
  id: string
  nome: string
  cor: string
  created_at: string
}

export interface Fornecedor {
  id: string
  nome: string
  cnpj: string | null
  created_at: string
}

export interface Produto {
  id: string
  /** null nos produtos sem controle de estoque (ex: compras de supermercado) */
  fornecedor_id: string | null
  nome: string
  /** false = vende sem limite de quantidade, sem fornecedor e sem custo */
  controla_estoque: boolean
  /** reajuste programado: a partir de reajuste_em, o preço passa a ser reajuste_valor */
  reajuste_valor?: number | null
  reajuste_em?: string | null
  /** bloqueado pelo administrador: não pode ser vendido */
  bloqueado?: boolean
  /** favorito: aparece no topo da lista de venda */
  favorito?: boolean
  estoque_inicial: number
  valor_compra: number
  valor_venda: number
  created_at: string
  fornecedores?: Fornecedor
}

export interface Vendedor {
  id: string
  nome: string
  telefone: string | null
  email?: string | null
  auth_user_id?: string | null
  is_admin: boolean
  pode_cadastrar_produto: boolean
  pode_cadastrar_participante: boolean
  pode_cadastrar_encontreiro: boolean
  pode_registrar_venda: boolean
  pode_ver_relatorios: boolean
  created_at: string
}

export interface Participante {
  id: string
  nome_completo: string
  telefone: string | null
  circulo_id: string | null
  created_at: string
  circulos?: Circulo
}

export interface Equipe {
  id: string
  nome: string
  created_at: string
}

export interface Encontreiro {
  id: string
  nome_completo: string
  telefone: string | null
  equipe_id: string | null
  created_at: string
  equipes?: Equipe
}

export interface Periodo {
  id: string
  nome: string
  ordem: number
  created_at: string
}

export type CompradorTipo = 'encontrista' | 'encontreiro'

export interface Venda {
  id: string
  periodo_id: string | null
  vendedor_id: string | null
  produto_id: string
  quantidade: number
  valor_unitario: number
  custo_unitario: number
  comprador_tipo: CompradorTipo
  encontrista_id: string | null
  encontreiro_id: string | null
  created_at: string
  produtos?: Produto
  periodos?: Periodo
  vendedores?: Vendedor
  participantes?: Participante
  encontreiros?: Encontreiro
}

export interface ProdutoEstoque extends Produto {
  quantidade_vendida: number
  estoque_atual: number
}

export type FormaPagamento = 'dinheiro' | 'debito' | 'credito' | 'pix'

export const FORMAS_PAGAMENTO: { id: FormaPagamento; label: string }[] = [
  { id: 'dinheiro', label: 'Dinheiro' },
  { id: 'debito', label: 'Cartão de Débito' },
  { id: 'credito', label: 'Cartão de Crédito' },
  { id: 'pix', label: 'Pix' },
]

export interface Pagamento {
  id: string
  comprador_tipo: CompradorTipo
  encontrista_id: string | null
  encontreiro_id: string | null
  valor: number
  forma: FormaPagamento
  vendedor_id: string | null
  created_at: string
  vendedores?: Vendedor
}
