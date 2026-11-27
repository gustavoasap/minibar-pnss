import { useMemo, useState, type ReactNode } from 'react'
import { ehEquipePais } from '../lib/pais'
import { contemBusca } from '../lib/textMatch'
import { useDuplicados } from '../hooks/useDuplicados'
import { AvisoDuplicados } from '../components/AvisoDuplicados'
import {
  LayoutDashboard,
  Boxes,
  Wallet,
  TrendingUp,
  PackageSearch,
  Receipt,
  AlertTriangle,
  Search,
  Users,
  HardHat,
  HandCoins,
  Trophy,
  Trash2,
  FileSpreadsheet,
  FileText,
} from 'lucide-react'
import { semControleEstoque } from '../lib/produto'
import { exportarExcel, exportarPdf } from '../lib/exportar'
import { useEstoque } from '../hooks/useEstoque'
import { useVendas } from '../hooks/useVendas'
import { usePagamentos } from '../hooks/usePagamentos'
import { useFornecedores } from '../hooks/useFornecedores'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { Sheet } from '../components/Sheet'
import { ComandaSheet } from '../components/ComandaSheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useToast } from '../components/Toast'
import { usePermissoes } from '../hooks/usePermissoes'
import { useData } from '../context/DataProvider'
import { FORMAS_PAGAMENTO, type Pagamento } from '../types'
import type { CompradorTipo, Venda } from '../types'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export type DestinoResumo = 'vendas' | 'estoque'

interface ResumoPageProps {
  /** Abre o relatório indicado (só quando a pessoa pode ver relatórios). */
  abrirRelatorio?: (aba: DestinoResumo) => void
}

interface Comprador {
  chave: string
  nome: string
  grupo: string
  cor?: string
  total: number
  ultima: string
  itens: { nome: string; quantidade: number; total: number }[]
}

// Agrupa as vendas por pessoa, na ordem de quem comprou por último.
function agruparPorPessoa(vendas: Venda[], tipo: CompradorTipo, limite: number): Comprador[] {
  const mapa = new Map<string, Comprador & { porProduto: Map<string, { nome: string; quantidade: number; total: number }> }>()
  for (const v of vendas) {
    if (v.comprador_tipo !== tipo) continue
    if (!v.produtos) continue // produto ainda sincronizando: não mostra item sem nome
    const id = tipo === 'encontrista' ? v.encontrista_id : v.encontreiro_id
    if (!id) continue
    let c = mapa.get(id)
    if (!c) {
      if (mapa.size >= limite) continue
      c = {
        chave: id,
        nome: (tipo === 'encontrista' ? v.participantes?.nome_completo : v.encontreiros?.nome_completo) ?? 'Pessoa removida',
        grupo: (tipo === 'encontrista' ? v.participantes?.circulos?.nome : v.encontreiros?.equipes?.nome) ?? '',
        cor: tipo === 'encontrista' ? v.participantes?.circulos?.cor : undefined,
        total: 0,
        ultima: v.created_at,
        itens: [],
        porProduto: new Map(),
      }
      mapa.set(id, c)
    }
    const valor = v.quantidade * v.valor_unitario
    c.total += valor
    const item = c.porProduto.get(v.produto_id) ?? { nome: v.produtos?.nome ?? 'Atualizando…', quantidade: 0, total: 0 }
    item.quantidade += v.quantidade
    item.total += valor
    c.porProduto.set(v.produto_id, item)
  }
  return [...mapa.values()].map(({ porProduto, ...c }) => ({ ...c, itens: [...porProduto.values()] }))
}

export function ResumoPage({ abrirRelatorio }: ResumoPageProps) {
  const duplicados = useDuplicados()
  const { data: estoque, loading } = useEstoque()
  const { data: vendas } = useVendas()
  const { data: pagamentos, remove: removerPagamento } = usePagamentos()
  const { isAdmin } = usePermissoes()
  const toast = useToast()
  const { participantes, encontreiros } = useData()
  const [apagarPg, setApagarPg] = useState<Pagamento | null>(null)
  const pessoaPg = (pg: Pagamento) =>
    pg.comprador_tipo === 'encontrista'
      ? { nome: participantes.find((x) => x.id === pg.encontrista_id)?.nome_completo ?? 'Encontrista não encontrado', tipo: 'Encontrista', grupo: participantes.find((x) => x.id === pg.encontrista_id)?.circulos?.nome }
      : { nome: encontreiros.find((x) => x.id === pg.encontreiro_id)?.nome_completo ?? 'Servo não encontrado', tipo: 'Servo', grupo: encontreiros.find((x) => x.id === pg.encontreiro_id)?.equipes?.nome }
  async function confirmarApagarPg() {
    if (!apagarPg) return
    const ok = await removerPagamento(apagarPg.id)
    setApagarPg(null)
    if (ok) toast.success('Pagamento excluído.')
    else toast.error('Não foi possível excluir. Só o administrador pode excluir pagamentos.')
  }
  const { data: fornecedores } = useFornecedores()
  const [busca, setBusca] = useState('')
  const [verPagamentos, setVerPagamentos] = useState(false)
  const [verAReceber, setVerAReceber] = useState(false)
  const [filtroReceber, setFiltroReceber] = useState<'' | CompradorTipo>('')
  const [comandaAberta, setComandaAberta] = useState<{ tipo: CompradorTipo; id: string; nome: string } | null>(null)
  const [fornecedorId, setFornecedorId] = useState('')

  const stats = useMemo(() => {
    const comEstoque = estoque.filter((p) => !semControleEstoque(p))
    const totalInicial = comEstoque.reduce((sum, p) => sum + p.estoque_inicial, 0)
    const totalVendido = estoque.reduce((sum, p) => sum + p.quantidade_vendida, 0)
    const totalAtual = comEstoque.reduce((sum, p) => sum + p.estoque_atual, 0)
    // Receita pelo preço de cada venda (preço da época), não pelo preço atual.
    let receita = 0
    let receitaEncontristas = 0
    let receitaServos = 0
    let receitaPais = 0
    for (const v of vendas) {
      const valor = v.quantidade * v.valor_unitario
      receita += valor
      if (v.comprador_tipo === 'encontrista') receitaEncontristas += valor
      else {
        receitaServos += valor
        if (ehEquipePais(v.encontreiros?.equipes?.nome)) receitaPais += valor
      }
    }
    const recebido = pagamentos.reduce((s, p) => s + p.valor, 0)
    return { totalInicial, totalVendido, totalAtual, receita, receitaEncontristas, receitaServos, receitaPais, recebido }
  }, [estoque, vendas, pagamentos])

  // Quanto cada pessoa ainda deve (compras - pagamentos), maior primeiro.
  const devedores = useMemo(() => {
    const mapa = new Map<string, { tipo: CompradorTipo; id: string; nome: string; grupo: string; cor?: string; compras: number; pago: number }>()
    const pegar = (tipo: CompradorTipo, id: string) => {
      const chave = `${tipo}:${id}`
      let x = mapa.get(chave)
      if (!x) {
        const p = tipo === 'encontrista' ? participantes.find((q) => q.id === id) : undefined
        const e = tipo === 'encontreiro' ? encontreiros.find((q) => q.id === id) : undefined
        x = {
          tipo,
          id,
          nome: p?.nome_completo ?? e?.nome_completo ?? 'Atualizando…',
          grupo: tipo === 'encontrista' ? (p?.circulos?.nome ? `Círculo ${p.circulos.nome}` : 'Sem círculo') : e?.equipes?.nome ? `Equipe ${e.equipes.nome}` : 'Sem equipe',
          cor: p?.circulos?.cor,
          compras: 0,
          pago: 0,
        }
        mapa.set(chave, x)
      }
      return x
    }
    for (const v of vendas) {
      const id = v.comprador_tipo === 'encontrista' ? v.encontrista_id : v.encontreiro_id
      if (id) pegar(v.comprador_tipo, id).compras += v.quantidade * v.valor_unitario
    }
    for (const pg of pagamentos) {
      const id = pg.comprador_tipo === 'encontrista' ? pg.encontrista_id : pg.encontreiro_id
      if (id) pegar(pg.comprador_tipo, id).pago += pg.valor
    }
    return [...mapa.values()]
      .map((x) => ({ ...x, saldo: Math.round((x.compras - x.pago) * 100) / 100 }))
      .filter((x) => x.saldo > 0)
      .sort((a, b) => b.saldo - a.saldo)
  }, [vendas, pagamentos, participantes, encontreiros])

  const negativos = useMemo(() => estoque.filter((p) => !semControleEstoque(p) && p.estoque_atual < 0), [estoque])

  const maisVendidos = useMemo(
    () =>
      [...estoque]
        .filter((p) => p.quantidade_vendida > 0)
        .sort((a, b) => b.quantidade_vendida - a.quantidade_vendida)
        .slice(0, 5),
    [estoque],
  )

  const estoqueFiltrado = useMemo(() => {
    const q = busca.trim().toLocaleLowerCase('pt-BR')
    return estoque.filter((p) => {
      if (fornecedorId === 'sem' && p.fornecedor_id) return false
      if (fornecedorId && fornecedorId !== 'sem' && p.fornecedor_id !== fornecedorId) return false
      if (q && !contemBusca(p.nome, q)) return false
      return true
    })
  }, [estoque, busca, fornecedorId])

  function linhasEstoque() {
    return estoqueFiltrado.map((p) => {
      const livre = semControleEstoque(p)
      return {
        Produto: p.nome,
        Fornecedor: p.fornecedores?.nome ?? 'Sem fornecedor',
        Preço: p.valor_venda,
        'Estoque inicial': livre ? 'livre' : p.estoque_inicial,
        Vendidos: p.quantidade_vendida,
        Restam: livre ? 'livre' : p.estoque_atual,
      }
    })
  }
  const descricaoFiltro = () =>
    [
      busca.trim() ? `Produto contém "${busca.trim()}"` : 'Todos os produtos',
      fornecedorId === 'sem' ? 'Sem fornecedor' : fornecedorId ? fornecedores.find((f) => f.id === fornecedorId)?.nome ?? '' : 'Todos os fornecedores',
    ].join(' · ')
  function baixarExcel() {
    exportarExcel('estoque-por-produto.xlsx', 'Estoque', linhasEstoque())
  }
  function baixarPdf() {
    exportarPdf({
      titulo: 'Estoque por produto',
      subtitulo: descricaoFiltro(),
      colunas: [{ titulo: 'Produto' }, { titulo: 'Fornecedor' }, { titulo: 'Preço', direita: true }, { titulo: 'Inicial', direita: true }, { titulo: 'Vendidos', direita: true }, { titulo: 'Restam', direita: true }],
      linhas: linhasEstoque().map((l) => [l.Produto, l.Fornecedor, currency.format(l.Preço), l['Estoque inicial'], l.Vendidos, l.Restam]),
    })
  }

  const ultimosEncontristas = useMemo(() => agruparPorPessoa(vendas, 'encontrista', 5), [vendas])
  const ultimosServos = useMemo(() => agruparPorPessoa(vendas, 'encontreiro', 5), [vendas])

  const card = 'overflow-hidden rounded-[var(--radius-card)] border border-sand-200 bg-white shadow-warm-sm'
  const cabecalho = (icone: ReactNode, titulo: string, extra?: ReactNode) => (
    <div className="flex items-center justify-between gap-2 border-b border-sand-200 px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        {icone}
        {titulo}
      </h3>
      {extra}
    </div>
  )
  const campo =
    'w-full rounded-lg border border-sand-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)]'

  const listaCompradores = (titulo: string, icone: ReactNode, lista: Comprador[], tipo: CompradorTipo) => (
    <section className={card}>
      {cabecalho(icone, titulo)}
      {lista.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-stone-400">Nenhuma venda ainda.</p>
      ) : (
        <ul className="divide-y divide-sand-100">
          {lista.map((c) => (
            <li key={c.chave} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-stone-900">{c.nome}</p>
                  <p className="flex items-center gap-1.5 truncate text-xs text-stone-500">
                    {tipo === 'encontrista' && c.cor && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.cor }} />}
                    {c.grupo ? `${tipo === 'encontrista' ? 'Círculo' : 'Equipe'} ${c.grupo}` : tipo === 'encontrista' ? 'Sem círculo' : 'Sem equipe'}
                    <span className="text-stone-300">·</span>
                    {hora(c.ultima)}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-stone-900 tabular-nums">{currency.format(c.total)}</span>
              </div>
              <ul className="mt-1.5 space-y-0.5">
                {c.itens.map((i) => (
                  <li key={i.nome} className="flex justify-between gap-3 text-xs text-stone-600">
                    <span className="min-w-0 truncate">
                      <span className="text-stone-400">{i.quantidade}×</span> {i.nome}
                    </span>
                    <span className="shrink-0 tabular-nums">{currency.format(i.total)}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <PageHeader icon={LayoutDashboard} title="Resumo" subtitle="Estoque e vendas em tempo real" />

      <AvisoDuplicados grupos={duplicados.grupos} />

      {negativos.length > 0 && (
        <div role="alert" className="mb-5 rounded-[var(--radius-card)] border-2 border-rose-300 bg-rose-50 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-bold text-rose-800 sm:text-lg">
                Atenção: {negativos.length} produto{negativos.length > 1 ? 's' : ''} com estoque negativo
              </p>
              <p className="mt-0.5 text-sm text-rose-700">
                Foi vendido mais do que o estoque cadastrado. Confira a contagem física e corrija o estoque inicial em Produtos.
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {negativos.map((p) => (
                  <li key={p.id} className="rounded-lg bg-white px-2.5 py-1 text-sm font-medium text-rose-800 ring-1 ring-rose-200">
                    {p.nome}: <span className="font-bold tabular-nums">{p.estoque_atual}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Receita até agora"
          value={currency.format(stats.receita)}
          tone="emerald"
          onClick={abrirRelatorio && (() => abrirRelatorio('vendas'))}
          linkLabel="Abrir relatório de vendas"
        />
        <StatCard
          icon={Boxes}
          label="Itens vendidos"
          value={stats.totalVendido.toString()}
          tone="brand"
          onClick={abrirRelatorio && (() => abrirRelatorio('vendas'))}
          linkLabel="Abrir relatório de vendas"
        />
        <StatCard
          icon={PackageSearch}
          label="Itens em estoque"
          value={stats.totalAtual.toString()}
          tone="gold"
          onClick={abrirRelatorio && (() => abrirRelatorio('estoque'))}
          linkLabel="Abrir relatório de estoque"
        />
        <StatCard
          icon={TrendingUp}
          label="Estoque inicial total"
          value={stats.totalInicial.toString()}
          tone="brand"
          onClick={abrirRelatorio && (() => abrirRelatorio('estoque'))}
          linkLabel="Abrir relatório de estoque"
        />
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <StatCard icon={Users} label="Vendas p/ encontristas" value={currency.format(stats.receitaEncontristas)} tone="stone" />
        <StatCard
          icon={HardHat}
          label="Vendas p/ servos"
          value={currency.format(stats.receitaServos)}
          tone="stone"
          hint={stats.receitaPais > 0 ? `inclui pais: ${currency.format(stats.receitaPais)}` : undefined}
        />
        <StatCard
          icon={HandCoins}
          label="Recebido (pagamentos)"
          value={currency.format(stats.recebido)}
          tone="stone"
          hint={pagamentos.length ? `${pagamentos.length} pagamento${pagamentos.length > 1 ? 's' : ''}` : undefined}
          onClick={() => setVerPagamentos(true)}
          linkLabel="Ver pagamentos recebidos"
        />
        <StatCard
          icon={Receipt}
          label="A receber (comandas)"
          value={currency.format(Math.max(0, stats.receita - stats.recebido))}
          tone="stone"
          hint={stats.receita > 0 ? `${Math.round((stats.recebido / stats.receita) * 100)}% já recebido` : undefined}
          onClick={() => setVerAReceber(true)}
          linkLabel="Ver quem deve (a receber)"
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        <section className={`${card} lg:col-span-3`}>
          {cabecalho(
            <Boxes className="h-4 w-4 text-stone-400" />,
            'Estoque por produto',
            <div className="flex items-center gap-1.5">
              <span className="hidden text-xs text-stone-400 min-[420px]:inline">
                {estoqueFiltrado.length} de {estoque.length}
              </span>
              <button
                onClick={baixarExcel}
                disabled={estoqueFiltrado.length === 0}
                title="Exportar para Excel"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-sand-200 bg-white px-2.5 text-xs font-medium text-stone-700 transition hover:bg-sand-50 disabled:opacity-40"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" /> Excel
              </button>
              <button
                onClick={baixarPdf}
                disabled={estoqueFiltrado.length === 0}
                title="Exportar em PDF"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-sand-200 bg-white px-2.5 text-xs font-medium text-stone-700 transition hover:bg-sand-50 disabled:opacity-40"
              >
                <FileText className="h-3.5 w-3.5 text-rose-600" /> PDF
              </button>
            </div>,
          )}
          <div className="grid gap-2 border-b border-sand-200 bg-sand-50/60 px-4 py-2.5 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Filtrar produto..." className={`${campo} pl-8`} />
            </div>
            <select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} className={campo} aria-label="Filtrar por fornecedor">
              <option value="">Todos os fornecedores</option>
              <option value="sem">Sem fornecedor</option>
              {fornecedores.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </div>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-stone-400">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-sand-300 border-t-brand-600" />
              Carregando...
            </div>
          ) : estoqueFiltrado.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <PackageSearch className="mb-2 h-7 w-7 text-stone-300" />
              <p className="text-sm text-stone-400">{estoque.length === 0 ? 'Nenhum produto cadastrado ainda.' : 'Nenhum produto com esse filtro.'}</p>
            </div>
          ) : (
            <div className="max-h-[64vh] overflow-auto overscroll-contain">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-[1] bg-white text-left text-[11px] font-semibold uppercase tracking-wide text-stone-500 shadow-[0_1px_0_var(--border)]">
                  <tr>
                    <th className="px-4 py-2.5">Produto</th>
                    <th className="hidden px-3 py-2.5 md:table-cell">Fornecedor</th>
                    <th className="hidden px-3 py-2.5 text-right sm:table-cell">Preço</th>
                    <th className="px-3 py-2.5 text-right">Vendidos</th>
                    <th className="px-4 py-2.5 text-right">Restam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-100">
                  {estoqueFiltrado.map((p) => {
                    const livre = semControleEstoque(p)
                    const negativo = !livre && p.estoque_atual < 0
                    const acabando = !livre && p.estoque_atual <= Math.max(2, p.estoque_inicial * 0.1)
                    const pct = !livre && p.estoque_inicial > 0 ? Math.min(100, (p.quantidade_vendida / p.estoque_inicial) * 100) : 0
                    return (
                      <tr key={p.id} className={`transition ${negativo ? 'bg-rose-50/70' : 'hover:bg-sand-50/70'}`}>
                        <td className="px-4 py-2.5">
                          <p className="font-medium leading-snug text-stone-900">{p.nome}</p>
                          <p className="text-xs text-stone-500 md:hidden">{p.fornecedores?.nome ?? (livre ? 'Sem fornecedor' : '')}</p>
                          {!livre && (
                            <div className="mt-1.5 h-1 w-full max-w-40 overflow-hidden rounded-full bg-sand-100">
                              <div className={`h-full rounded-full ${acabando ? 'bg-rose-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </td>
                        <td className="hidden px-3 py-2.5 text-stone-600 md:table-cell">
                          {p.fornecedores?.nome ?? <span className="text-stone-400">Sem fornecedor</span>}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2.5 text-right text-stone-500 sm:table-cell">
                          {currency.format(p.valor_venda)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right text-stone-600 tabular-nums">
                          {livre ? p.quantidade_vendida : `${p.quantidade_vendida}/${p.estoque_inicial}`}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          <span
                            className={`inline-flex min-w-10 justify-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                              livre
                                ? 'bg-emerald-50 text-emerald-700'
                                : negativo
                                  ? 'bg-rose-600 text-white'
                                  : p.estoque_atual === 0
                                    ? 'bg-sand-100 text-stone-400'
                                    : acabando
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-sand-100 text-stone-700'
                            }`}
                          >
                            {livre ? 'livre' : p.estoque_atual}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <section className={card}>
            {cabecalho(<Trophy className="h-4 w-4 text-gold-500" />, 'Mais vendidos')}
            {maisVendidos.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-stone-400">Nenhuma venda ainda.</p>
            ) : (
              <ol className="divide-y divide-sand-100">
                {maisVendidos.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sand-100 text-xs font-semibold text-stone-600">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium text-stone-900">{p.nome}</span>
                    <span className="shrink-0 text-stone-500 tabular-nums">{p.quantidade_vendida} un.</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          {listaCompradores('Últimas vendas · Encontristas', <Users className="h-4 w-4 text-stone-400" />, ultimosEncontristas, 'encontrista')}
          {listaCompradores('Últimas vendas · Servos', <HardHat className="h-4 w-4 text-stone-400" />, ultimosServos, 'encontreiro')}
        </div>
      </div>
      <Sheet open={verPagamentos} title="Pagamentos recebidos" onClose={() => setVerPagamentos(false)}>
        {pagamentos.length === 0 ? (
          <p className="py-10 text-center text-sm text-stone-400">Nenhum pagamento lançado.</p>
        ) : (
          <>
            <p className="mb-3 text-xs text-stone-500">
              Pagamentos lançados com “Pago na hora” na venda do servo ou pelo botão “Lançar pagamento” da comanda. Excluir uma venda não apaga o pagamento dela.
            </p>
            <ul className="divide-y divide-sand-100 overflow-hidden rounded-xl border border-sand-200">
              {pagamentos.map((pg) => {
                const ps = pessoaPg(pg)
                return (
                  <li key={pg.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-stone-900">{ps.nome}</p>
                      <p className="truncate text-xs text-stone-500">
                        {ps.tipo}
                        {ps.grupo ? ` · ${ps.grupo}` : ''} · {FORMAS_PAGAMENTO.find((f) => f.id === pg.forma)?.label ?? pg.forma} ·{' '}
                        {new Date(pg.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        {pg.vendedores?.nome ? ` · por ${pg.vendedores.nome}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-emerald-700 tabular-nums">{currency.format(pg.valor)}</span>
                    {isAdmin && (
                      <button
                        onClick={() => setApagarPg(pg)}
                        aria-label="Excluir pagamento"
                        className="rounded-lg p-1.5 text-stone-300 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            <p className="mt-3 flex justify-between text-sm font-semibold text-stone-900">
              <span>Total recebido</span>
              <span className="tabular-nums">{currency.format(stats.recebido)}</span>
            </p>
          </>
        )}
      </Sheet>

      <ConfirmDialog
        open={!!apagarPg}
        title="Excluir pagamento?"
        description={apagarPg ? `${currency.format(apagarPg.valor)} de ${pessoaPg(apagarPg).nome} será removido da comanda.` : ''}
        confirmLabel="Excluir"
        onConfirm={confirmarApagarPg}
        onCancel={() => setApagarPg(null)}
      />
      <Sheet open={verAReceber} title="A receber (comandas)" onClose={() => setVerAReceber(false)}>
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-sand-100 p-1">
          {(
            [
              ['', 'Geral'],
              ['encontrista', 'Encontristas'],
              ['encontreiro', 'Servos'],
            ] as const
          ).map(([id, rotulo]) => (
            <button
              key={id}
              onClick={() => setFiltroReceber(id)}
              aria-pressed={filtroReceber === id}
              className={`rounded-lg py-2 text-sm font-semibold transition ${filtroReceber === id ? 'bg-white text-brand-800 shadow-warm' : 'text-stone-500'}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        {devedores.filter((x) => !filtroReceber || x.tipo === filtroReceber).length === 0 ? (
          <p className="py-10 text-center text-sm text-stone-400">Ninguém com valor a pagar.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-stone-500">Toque no nome para abrir a comanda detalhada.</p>
            <ul className="divide-y divide-sand-100 overflow-hidden rounded-xl border border-sand-200">
              {devedores.filter((x) => !filtroReceber || x.tipo === filtroReceber).map((x) => (
                <li key={`${x.tipo}:${x.id}`}>
                  <button
                    onClick={() => setComandaAberta({ tipo: x.tipo, id: x.id, nome: x.nome })}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-sand-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-stone-900 underline decoration-dotted decoration-stone-300 underline-offset-4">{x.nome}</p>
                      <p className="flex items-center gap-1.5 truncate text-xs text-stone-500">
                        <span className={x.tipo === 'encontrista' ? 'text-sky-700' : 'text-amber-700'}>{x.tipo === 'encontrista' ? 'Encontrista' : 'Servo'}</span>
                        {x.cor && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: x.cor }} />}
                        {x.grupo}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-stone-900 tabular-nums">{currency.format(x.saldo)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between text-sm font-semibold text-stone-900">
              <span>Total a receber</span>
              <span className="tabular-nums">{currency.format(devedores.filter((x) => !filtroReceber || x.tipo === filtroReceber).reduce((t, x) => t + x.saldo, 0))}</span>
            </p>
          </>
        )}
      </Sheet>

      <ComandaSheet
        open={!!comandaAberta}
        onClose={() => setComandaAberta(null)}
        tipo={comandaAberta?.tipo ?? 'encontrista'}
        nome={comandaAberta?.nome ?? ''}
        encontristaId={comandaAberta?.tipo === 'encontrista' ? comandaAberta.id : undefined}
        encontreiroId={comandaAberta?.tipo === 'encontreiro' ? comandaAberta.id : undefined}
      />
    </div>
  )
}
