import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase, backendMode } from '../lib/supabase'
import { CIRCULOS_PADRAO } from '../lib/circulosPadrao'
import { semControleEstoque } from '../lib/produto'
import type {
  Circulo,
  Encontreiro,
  Equipe,
  Fornecedor,
  Pagamento,
  Participante,
  Periodo,
  Produto,
  ProdutoEstoque,
  Vendedor,
  Venda,
} from '../types'

// ============================================================
// Desempenho com várias pessoas usando ao mesmo tempo
// ------------------------------------------------------------
// - Cada tabela é buscada UMA vez, SEM joins (consultas leves). As relações
//   (fornecedor do produto, círculo do encontrista, produto da venda...) são
//   montadas aqui no próprio aparelho, a partir das listas já carregadas.
// - O estoque atual é calculado no aparelho (estoque inicial - vendas), sem
//   uma consulta extra à view a cada venda.
// - Uma ÚNICA conexão realtime para todas as tabelas. Quando alguém registra
//   uma venda, o evento já traz a linha nova, que é aplicada direto na lista
//   — sem cada um dos 15 celulares rebaixar todas as vendas do banco.
// - Ao voltar para o app (celular saiu da tela) ou reconectar, sincroniza
//   tudo de novo, para não ficar com dado velho.
// ============================================================

type Tabela =
  | 'periodos'
  | 'vendedores'
  | 'circulos'
  | 'fornecedores'
  | 'produtos'
  | 'participantes'
  | 'equipes'
  | 'encontreiros'
  | 'vendas'
  | 'pagamentos'

const TABELAS: Tabela[] = [
  'periodos',
  'vendedores',
  'circulos',
  'fornecedores',
  'produtos',
  'participantes',
  'equipes',
  'encontreiros',
  'vendas',
  'pagamentos',
]

type Row = { id: string } & Record<string, any>

const ORDEM_CIRCULOS = CIRCULOS_PADRAO.map((c) => c.nome)
const PAGINA = 1000

// O Supabase devolve no máximo 1000 linhas por consulta; durante o retiro as
// vendas passam disso, então buscamos em páginas.
// Internet oscilando no retiro: tenta de novo algumas vezes antes de desistir.
async function buscarTudo(tabela: Tabela): Promise<Row[] | null> {
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    try {
      const r = await buscarTudoUmaVez(tabela)
      if (r) return r
    } catch {
      /* falha de rede ("Load failed"): tenta de novo */
    }
    await new Promise((res) => setTimeout(res, 800 * (tentativa + 1)))
  }
  return null
}

async function buscarTudoUmaVez(tabela: Tabela): Promise<Row[] | null> {
  if (!supabase) return null
  const base = () => supabase.from(tabela).select('*')
  if (backendMode !== 'real') {
    const { data } = await base()
    return (data as Row[]) ?? null
  }
  const todas: Row[] = []
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await base().order('id', { ascending: true }).range(de, de + PAGINA - 1)
    if (error) return null
    todas.push(...(data as Row[]))
    if (!data || data.length < PAGINA) break
  }
  return todas
}

function porNome<T>(campo: keyof T) {
  return (a: T, b: T) => String(a[campo] ?? '').localeCompare(String(b[campo] ?? ''), 'pt-BR', { numeric: true, sensitivity: 'base' })
}
function porDataDesc(a: { created_at: string }, b: { created_at: string }) {
  return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0
}
function indexar<T extends { id: string }>(rows: T[]) {
  const m = new Map<string, T>()
  for (const r of rows) m.set(r.id, r)
  return m
}

type Store = Record<Tabela, Row[]>
const STORE_VAZIO: Store = {
  periodos: [],
  vendedores: [],
  circulos: [],
  fornecedores: [],
  produtos: [],
  participantes: [],
  equipes: [],
  encontreiros: [],
  vendas: [],
  pagamentos: [],
}

interface DataState {
  loading: boolean
  periodos: Periodo[]
  vendedores: Vendedor[]
  circulos: Circulo[]
  fornecedores: Fornecedor[]
  produtos: Produto[]
  participantes: Participante[]
  equipes: Equipe[]
  encontreiros: Encontreiro[]
  estoque: ProdutoEstoque[]
  vendas: Venda[]
  pagamentos: Pagamento[]
  /** Aplica na tela, na hora, linhas que este aparelho acabou de gravar. */
  aplicarLocal: (tabela: Tabela, rows: Row[]) => void
  removerLocal: (tabela: Tabela, ids: string[]) => void
  refreshPeriodos: () => Promise<void>
  refreshVendedores: () => Promise<void>
  refreshCirculos: () => Promise<void>
  refreshFornecedores: () => Promise<void>
  refreshProdutos: () => Promise<void>
  refreshParticipantes: () => Promise<void>
  refreshEquipes: () => Promise<void>
  refreshEncontreiros: () => Promise<void>
  refreshEstoque: () => Promise<void>
  refreshVendas: () => Promise<void>
  refreshPagamentos: () => Promise<void>
}

const DataContext = createContext<DataState | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store>(STORE_VAZIO)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async (tabela: Tabela) => {
    let rows = await buscarTudo(tabela)
    if (!rows) return
    if (tabela === 'circulos' && rows.length === 0 && supabase) {
      // Defesa extra: cria os círculos padrão se ainda não existirem.
      await supabase.from('circulos').insert(CIRCULOS_PADRAO)
      rows = (await buscarTudo('circulos')) ?? []
    }
    setStore((s) => ({ ...s, [tabela]: rows! }))
  }, [])

  const refreshTodas = useCallback(() => Promise.all(TABELAS.map((t) => refresh(t))), [refresh])

  const aplicarLocal = useCallback((tabela: Tabela, rows: Row[]) => {
    if (rows.length === 0) return
    setStore((s) => {
      const m = indexar(s[tabela])
      for (const r of rows) m.set(r.id, { ...m.get(r.id), ...r })
      return { ...s, [tabela]: [...m.values()] }
    })
  }, [])

  const removerLocal = useCallback((tabela: Tabela, ids: string[]) => {
    if (ids.length === 0) return
    const set = new Set(ids)
    setStore((s) => ({ ...s, [tabela]: s[tabela].filter((r) => !set.has(r.id)) }))
  }, [])

  // Carga inicial.
  useEffect(() => {
    refreshTodas().then(() => setLoading(false))
  }, [refreshTodas])

  // Uma única conexão realtime, aplicando cada mudança direto no estado.
  useEffect(() => {
    if (backendMode !== 'real' || !supabase) return
    let primeiraConexao = true
    let channel = supabase.channel('minibar-dados')
    for (const tabela of TABELAS) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'pnss', table: tabela }, (payload: any) => {
        if (payload.eventType === 'DELETE') {
          if (payload.old?.id) removerLocal(tabela, [payload.old.id])
        } else if (payload.new?.id) {
          aplicarLocal(tabela, [payload.new])
        }
      })
    }
    channel.subscribe((status: string) => {
      // Reconectou depois de cair (sinal ruim no retiro): ressincroniza.
      if (status === 'SUBSCRIBED') {
        if (!primeiraConexao) refreshTodas()
        primeiraConexao = false
      }
    })
    return () => {
      supabase.removeChannel(channel)
    }
  }, [aplicarLocal, removerLocal, refreshTodas])

  // Celular voltou da tela bloqueada / outro app: ressincroniza (no máximo
  // uma vez a cada 20s), porque o realtime pode ter caído nesse intervalo.
  const ultimaSync = useRef(Date.now())
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - ultimaSync.current < 20_000) return
      ultimaSync.current = Date.now()
      refreshTodas()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refreshTodas])

  // ---------- Dados derivados (relações montadas no aparelho) ----------
  const periodos = useMemo(
    () => [...(store.periodos as Periodo[])].sort((a, b) => a.ordem - b.ordem),
    [store.periodos],
  )
  const vendedores = useMemo(() => [...(store.vendedores as Vendedor[])].sort(porNome<Vendedor>('nome')), [store.vendedores])
  const circulos = useMemo(
    () =>
      [...(store.circulos as Circulo[])].sort((a, b) => {
        const ia = ORDEM_CIRCULOS.indexOf(a.nome)
        const ib = ORDEM_CIRCULOS.indexOf(b.nome)
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
      }),
    [store.circulos],
  )
  const fornecedores = useMemo(
    () => [...(store.fornecedores as Fornecedor[])].sort(porNome<Fornecedor>('nome')),
    [store.fornecedores],
  )
  const equipes = useMemo(() => [...(store.equipes as Equipe[])].sort(porNome<Equipe>('nome')), [store.equipes])

  const produtos = useMemo(() => {
    const forn = indexar(fornecedores)
    return (store.produtos as Produto[])
      .map((p) => ({
        ...p,
        controla_estoque: !semControleEstoque(p),
        valor_venda: Number(p.valor_venda),
        valor_compra: Number(p.valor_compra),
        reajuste_valor: p.reajuste_valor != null ? Number(p.reajuste_valor) : null,
        fornecedores: p.fornecedor_id ? forn.get(p.fornecedor_id) : undefined,
      }))
      .sort(porDataDesc)
  }, [store.produtos, fornecedores])

  const participantes = useMemo(() => {
    const circ = indexar(circulos)
    return (store.participantes as Participante[])
      .map((p) => ({ ...p, circulos: p.circulo_id ? circ.get(p.circulo_id) : undefined }))
      .sort(porNome<Participante>('nome_completo'))
  }, [store.participantes, circulos])

  const encontreiros = useMemo(() => {
    const eq = indexar(equipes)
    return (store.encontreiros as Encontreiro[])
      .map((e) => ({ ...e, equipes: e.equipe_id ? eq.get(e.equipe_id) : undefined }))
      .sort(porNome<Encontreiro>('nome_completo'))
  }, [store.encontreiros, equipes])

  const vendas = useMemo(() => {
    const prod = indexar(produtos)
    const per = indexar(periodos)
    const vend = indexar(vendedores)
    const part = indexar(participantes)
    const enc = indexar(encontreiros)
    return (store.vendas as Venda[])
      .map((v) => ({
        ...v,
        valor_unitario: Number(v.valor_unitario),
        custo_unitario: Number(v.custo_unitario),
        produtos: prod.get(v.produto_id),
        periodos: v.periodo_id ? per.get(v.periodo_id) : undefined,
        vendedores: v.vendedor_id ? vend.get(v.vendedor_id) : undefined,
        participantes: v.encontrista_id ? part.get(v.encontrista_id) : undefined,
        encontreiros: v.encontreiro_id ? enc.get(v.encontreiro_id) : undefined,
      }))
      .sort(porDataDesc)
  }, [store.vendas, produtos, periodos, vendedores, participantes, encontreiros])

  const pagamentos = useMemo(() => {
    const vend = indexar(vendedores)
    return (store.pagamentos as Pagamento[])
      .map((p) => ({ ...p, valor: Number(p.valor), vendedores: p.vendedor_id ? vend.get(p.vendedor_id) : undefined }))
      .sort(porDataDesc)
  }, [store.pagamentos, vendedores])

  // Autocorreção: se chegou (pelo tempo real) uma venda/pagamento de um
  // produto ou pessoa que este aparelho ainda não tem na lista, busca de novo
  // a tabela que está faltando (uma vez por conjunto de ids faltantes).
  const faltantesTentados = useRef('')
  useEffect(() => {
    if (loading) return
    const temProduto = new Set(store.produtos.map((p) => p.id))
    const temPart = new Set(store.participantes.map((p) => p.id))
    const temEnc = new Set(store.encontreiros.map((p) => p.id))
    const faltaProd: string[] = []
    const faltaPart: string[] = []
    const faltaEnc: string[] = []
    for (const v of store.vendas as Venda[]) {
      if (!temProduto.has(v.produto_id)) faltaProd.push(v.produto_id)
      if (v.encontrista_id && !temPart.has(v.encontrista_id)) faltaPart.push(v.encontrista_id)
      if (v.encontreiro_id && !temEnc.has(v.encontreiro_id)) faltaEnc.push(v.encontreiro_id)
    }
    const chave = [faltaProd, faltaPart, faltaEnc].map((l) => [...new Set(l)].sort().join(',')).join('|')
    if (chave === '||' || chave === faltantesTentados.current) return
    faltantesTentados.current = chave
    if (faltaProd.length) refresh('produtos')
    if (faltaPart.length) refresh('participantes')
    if (faltaEnc.length) refresh('encontreiros')
  }, [loading, store.vendas, store.produtos, store.participantes, store.encontreiros, refresh])

  const estoque = useMemo(() => {
    const vendido = new Map<string, number>()
    for (const v of store.vendas as Venda[]) vendido.set(v.produto_id, (vendido.get(v.produto_id) ?? 0) + v.quantidade)
    return produtos
      .map((p) => {
        const q = vendido.get(p.id) ?? 0
        return { ...p, quantidade_vendida: q, estoque_atual: p.controla_estoque ? p.estoque_inicial - q : 0 }
      })
      .sort(porNome<ProdutoEstoque>('nome'))
  }, [produtos, store.vendas])

  // ---------- Funções de atualização (compatíveis com os hooks) ----------
  const refreshFns = useMemo(
    () => ({
      refreshPeriodos: () => refresh('periodos'),
      refreshVendedores: () => refresh('vendedores'),
      refreshCirculos: () => refresh('circulos'),
      refreshFornecedores: () => refresh('fornecedores'),
      refreshProdutos: () => refresh('produtos'),
      refreshParticipantes: () => refresh('participantes'),
      refreshEquipes: () => refresh('equipes'),
      refreshEncontreiros: () => refresh('encontreiros'),
      // Estoque é derivado de produtos + vendas.
      refreshEstoque: async () => {},
      refreshVendas: () => refresh('vendas'),
      refreshPagamentos: () => refresh('pagamentos'),
    }),
    [refresh],
  )

  const value = useMemo<DataState>(
    () => ({
      loading,
      periodos,
      vendedores,
      circulos,
      fornecedores,
      produtos,
      participantes,
      equipes,
      encontreiros,
      estoque,
      vendas,
      pagamentos,
      aplicarLocal,
      removerLocal,
      ...refreshFns,
    }),
    [loading, periodos, vendedores, circulos, fornecedores, produtos, participantes, equipes, encontreiros, estoque, vendas, pagamentos, aplicarLocal, removerLocal, refreshFns],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData precisa ser usado dentro de <DataProvider>')
  return ctx
}
