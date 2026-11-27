import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ehEquipePais } from '../lib/pais'
import type * as XLSXType from 'xlsx'
import {
  BarChart3,
  Boxes,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Layers,
  Package,
  Scale,
  SlidersHorizontal,
  Trash2,
  X,
  FileText,
  MousePointerClick,
  Pencil,
  UserCheck,
} from 'lucide-react'
import { RelatorioVendedores } from '../components/RelatorioVendedores'
import { useEstoque } from '../hooks/useEstoque'
import { useVendas } from '../hooks/useVendas'
import { usePeriodos } from '../hooks/usePeriodos'
import { useCirculos } from '../hooks/useCirculos'
import { useEquipes } from '../hooks/useEquipes'
import { useParticipantes } from '../hooks/useParticipantes'
import { useEncontreiros } from '../hooks/useEncontreiros'
import { useProdutos } from '../hooks/useProdutos'
import { useFornecedores } from '../hooks/useFornecedores'
import { Sheet } from '../components/Sheet'
import { EditarVendaSheet } from '../components/EditarVendaSheet'
import { exportarPdf } from '../lib/exportar'
import { usePermissoes } from '../hooks/usePermissoes'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useToast } from '../components/Toast'
import { semControleEstoque } from '../lib/produto'
import { dataDaVenda, periodoCurto } from '../lib/retiro'
import type { CompradorTipo, Venda } from '../types'

// =====================================================================
// Central de Relatórios — só apresentação. Filtros, cálculos e exportações
// são os mesmos de antes (aplicarFiltros, agregações e chamadas a exportar).
// =====================================================================

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const inteiro = new Intl.NumberFormat('pt-BR')
const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const PAGINA = 100

export type AbaRelatorio = 'estoque' | 'vendas' | 'vendedores' | 'produtos' | 'dre'
type Aba = AbaRelatorio

const ABAS: { id: Aba; label: string; icone: typeof Package; descricao: string }[] = [
  { id: 'vendas', label: 'Vendas', icone: BarChart3, descricao: 'Lançamentos de venda' },
  { id: 'vendedores', label: 'Vendedores', icone: UserCheck, descricao: 'O que cada vendedor vendeu' },
  { id: 'estoque', label: 'Estoque', icone: Boxes, descricao: 'Saldos e valores a custo' },
  { id: 'produtos', label: 'Produtos', icone: Package, descricao: 'Desempenho por produto' },
  { id: 'dre', label: 'DRE', icone: Scale, descricao: 'Demonstração do resultado' },
]

async function exportar(nomeArquivo: string, aba: string, linhas: Record<string, unknown>[]) {
  const XLSX: typeof XLSXType = await import('xlsx')
  const ws = XLSX.utils.json_to_sheet(linhas)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, aba)
  XLSX.writeFile(wb, nomeArquivo)
}

interface Filtros {
  periodoId: string
  tipo: CompradorTipo | ''
  circuloId: string
  encontristaId: string
  equipeId: string
  encontreiroId: string
  produtoId: string
  /** '' = todos, 'sem' = produtos sem fornecedor, ou id do fornecedor */
  fornecedorId: string
}

const FILTROS_VAZIOS: Filtros = {
  periodoId: '',
  tipo: '',
  circuloId: '',
  encontristaId: '',
  equipeId: '',
  encontreiroId: '',
  produtoId: '',
  fornecedorId: '',
}

// Filtros independentes: cada um restringe o conjunto de vendas por conta
// própria, e podem ser combinados livremente.
function aplicarFiltros(vendas: Venda[], f: Filtros): Venda[] {
  return vendas.filter((v) => {
    if (f.periodoId && v.periodo_id !== f.periodoId) return false
    if (f.tipo && v.comprador_tipo !== f.tipo) return false
    if (f.produtoId && v.produto_id !== f.produtoId) return false
    if (f.fornecedorId === 'sem' && v.produtos?.fornecedor_id) return false
    if (f.fornecedorId && f.fornecedorId !== 'sem' && v.produtos?.fornecedor_id !== f.fornecedorId) return false
    if (f.circuloId && v.participantes?.circulo_id !== f.circuloId) return false
    if (f.encontristaId && v.encontrista_id !== f.encontristaId) return false
    if (f.equipeId && v.encontreiros?.equipe_id !== f.equipeId) return false
    if (f.encontreiroId && v.encontreiro_id !== f.encontreiroId) return false
    return true
  })
}

function calcularDre(vendas: Venda[]) {
  let receita = 0
  let cmv = 0
  for (const v of vendas) {
    receita += v.quantidade * v.valor_unitario
    cmv += v.quantidade * v.custo_unitario
  }
  return { receita, cmv, lucro: receita - cmv }
}

// ---------------------------------------------------------------------
// Peças visuais
// ---------------------------------------------------------------------
const superficie = 'rounded-[var(--radius-card)] border border-sand-200 bg-white shadow-warm-sm'

function Kpi({
  rotulo,
  valor,
  detalhe,
  tom,
  icone,
}: {
  rotulo: string
  valor: string
  detalhe?: ReactNode
  tom?: 'positivo' | 'negativo'
  icone?: ReactNode
}) {
  return (
    <div className="min-w-0 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-stone-500">
        {icone}
        <span className="truncate">{rotulo}</span>
      </div>
      <p
        className={`mt-1.5 truncate text-xl font-semibold tracking-tight tabular-nums sm:text-[26px] sm:leading-8 ${
          tom === 'positivo' ? 'text-emerald-700' : tom === 'negativo' ? 'text-rose-600' : 'text-stone-900'
        }`}
      >
        {valor}
      </p>
      {detalhe && <p className="mt-0.5 truncate text-xs text-stone-500">{detalhe}</p>}
    </div>
  )
}

// Faixa de indicadores com divisórias finas (estilo painel financeiro).
function FaixaKpi({ children, colunas = 4 }: { children: ReactNode; colunas?: 2 | 3 | 4 }) {
  const grid = colunas === 4 ? 'lg:grid-cols-4' : colunas === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
  return (
    <div className={`${superficie} grid grid-cols-2 gap-px overflow-hidden bg-sand-200 ${grid}`}>{children}</div>
  )
}

function BotaoExportar({ onClick, rotulo = 'Exportar' }: { onClick: () => void; rotulo?: string }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sand-200 bg-white px-3 text-sm font-medium text-stone-700 shadow-warm-sm transition hover:border-sand-300 hover:bg-sand-50 active:scale-[0.98]"
    >
      <Download className="h-4 w-4 text-stone-500" />
      <span>{rotulo}</span>
      <span className="hidden rounded bg-sand-100 px-1 text-[10px] font-semibold text-stone-500 sm:inline">XLSX</span>
    </button>
  )
}

// Área de resultados: título, contagem, ações e conteúdo.
// Linha de contexto: "Período: Todos | Tipo: Geral | Produto: Todos".
function Contexto({ itens }: { itens: [string, string][] }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-stone-600">
      {itens.map(([k, v], i) => (
        <span key={k} className="inline-flex items-center gap-2.5">
          {i > 0 && <span className="h-3 w-px bg-sand-300" aria-hidden="true" />}
          <span>
            <b className="font-semibold text-stone-800">{k}:</b> {v}
          </span>
        </span>
      ))}
    </p>
  )
}

function Resultados({
  titulo,
  subtitulo,
  contexto,
  acoes,
  children,
  rodape,
}: {
  titulo: string
  subtitulo?: string
  contexto?: [string, string][]
  acoes?: ReactNode
  children: ReactNode
  rodape?: ReactNode
}) {
  return (
    <section className={`${superficie} overflow-hidden`} aria-label={titulo}>
      <header className="flex flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-lg font-medium tracking-tight text-stone-900">{titulo}</h3>
          {contexto && <Contexto itens={contexto} />}
          {subtitulo && <p className="mt-0.5 text-xs text-stone-500">{subtitulo}</p>}
        </div>
        {acoes && <div className="flex shrink-0 items-center gap-2">{acoes}</div>}
      </header>
      {children}
      {rodape}
    </section>
  )
}

function Grafico({ titulo, contexto, children, className = '' }: { titulo: string; contexto?: [string, string][]; children: ReactNode; className?: string }) {
  return (
    <section className={`${superficie} p-4 sm:p-5 ${className}`}>
      <h3 className="text-lg font-medium tracking-tight text-stone-900">{titulo}</h3>
      {contexto && <Contexto itens={contexto} />}
      <div className="mt-4">{children}</div>
    </section>
  )
}

// Gráfico de linhas (SVG puro) com até duas séries.
function Linhas({
  pontos,
  series,
}: {
  pontos: { rotulo: string; valores: number[] }[]
  series: { nome: string; cor: string }[]
}) {
  if (pontos.length === 0) return <p className="py-10 text-center text-sm text-stone-400">Sem dados com esses filtros.</p>
  const W = 640
  const H = 240
  const m = { t: 10, r: 34, b: 30, l: 60 }
  const max = Math.max(1, ...pontos.flatMap((p) => p.valores))
  const passo = Math.pow(10, Math.floor(Math.log10(max)))
  const topo = Math.ceil(max / passo) * passo
  const y = (v: number) => m.t + (H - m.t - m.b) * (1 - v / topo)
  const x = (i: number) => (pontos.length === 1 ? (W + m.l - m.r) / 2 : m.l + ((W - m.l - m.r) * i) / (pontos.length - 1))
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => topo * f)
  const pularX = Math.max(1, Math.ceil(pontos.length / 7))
  const curto = (v: number) => (v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v)}`)
  return (
    <div>
      <p className="mb-1 text-[11px] text-stone-400 sm:hidden">Deslize para o lado para ver todo o gráfico →</p>
      <div className="-mx-1 overflow-x-auto px-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[540px] sm:min-w-0" role="img" aria-label="Evolução da receita por horário">
        {marcas.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="#ebe7e0" strokeWidth={1} />
            <text x={m.l - 8} y={y(v) + 4} textAnchor="end" className="fill-stone-500" fontSize={11}>
              {curto(v)}
            </text>
          </g>
        ))}
        <line x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} stroke="#44403c" strokeWidth={1.2} />
        {pontos.map((p, i) =>
          i % pularX === 0 || i === pontos.length - 1 ? (
            <text key={p.rotulo} x={x(i)} y={H - 10} textAnchor="middle" className="fill-stone-600" fontSize={11}>
              {p.rotulo}
            </text>
          ) : null,
        )}
        {series.map((s, si) => (
          <g key={s.nome}>
            <polyline
              fill="none"
              stroke={s.cor}
              strokeWidth={2}
              strokeLinejoin="round"
              points={pontos.map((p, i) => `${x(i)},${y(p.valores[si] ?? 0)}`).join(' ')}
            />
            {pontos.map((p, i) => (
              <circle key={i} cx={x(i)} cy={y(p.valores[si] ?? 0)} r={3.5} fill="#fff" stroke={s.cor} strokeWidth={1.8}>
                <title>{`${s.nome} · ${p.rotulo}: ${currency.format(p.valores[si] ?? 0)}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-stone-600">
        {series.map((s) => (
          <span key={s.nome} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ backgroundColor: s.cor }} />
            {s.nome}
          </span>
        ))}
      </div>
    </div>
  )
}

// Barras horizontais simples (CSS), proporcionais ao maior valor.
function Barras({ itens, cor = 'bg-brand-600', formatar = currency.format }: { itens: { rotulo: string; valor: number; extra?: string }[]; cor?: string; formatar?: (n: number) => string }) {
  const max = Math.max(1, ...itens.map((i) => Math.abs(i.valor)))
  if (itens.length === 0) return <p className="py-6 text-center text-sm text-stone-400">Sem dados com esses filtros.</p>
  return (
    <ul className="space-y-2.5">
      {itens.map((i) => (
        <li key={i.rotulo}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-stone-700">{i.rotulo}</span>
            <span className="shrink-0 font-semibold text-stone-900 tabular-nums">
              {formatar(i.valor)}
              {i.extra && <span className="ml-1.5 text-xs font-normal text-stone-400">{i.extra}</span>}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-sand-100">
            <div className={`h-full rounded-full ${cor}`} style={{ width: `${(Math.abs(i.valor) / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function BadgeTipo({ tipo, pais }: { tipo: CompradorTipo; pais?: boolean }) {
  if (pais)
    return (
      <span className="inline-flex items-center rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
        Pais
      </span>
    )
  return tipo === 'encontrista' ? (
    <span className="inline-flex items-center rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 ring-1 ring-inset ring-sky-200">
      Encontrista
    </span>
  ) : (
    <span className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-200">
      Servo
    </span>
  )
}

function BadgeGrupo({ v }: { v: Venda }) {
  if (v.comprador_tipo === 'encontrista') {
    const c = v.participantes?.circulos
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-sand-200 bg-white px-2 py-0.5 text-xs text-stone-700">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c?.cor ?? '#d3cdc3' }} />
        <span className="truncate">{c?.nome ?? 'Sem círculo'}</span>
      </span>
    )
  }
  return (
    <span className="inline-flex max-w-full items-center rounded-full border border-sand-200 bg-sand-50 px-2 py-0.5 text-xs text-stone-700">
      <span className="truncate">{v.encontreiros?.equipes?.nome ?? 'Sem equipe'}</span>
    </span>
  )
}

function Vazio({ texto = 'Nenhum resultado com esses filtros.' }: { texto?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-sand-100 text-stone-400">
        <FileSpreadsheet className="h-5 w-5" />
      </span>
      <p className="text-sm font-medium text-stone-700">{texto}</p>
      <p className="mt-0.5 text-xs text-stone-500">Ajuste ou limpe os filtros para ver mais dados.</p>
    </div>
  )
}

function Carregando() {
  return (
    <div className="space-y-2 p-4 sm:p-5" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-9 animate-pulse rounded-lg bg-sand-100" />
      ))}
    </div>
  )
}

function MostrarMais({ total, exibindo, onMais }: { total: number; exibindo: number; onMais: () => void }) {
  if (total <= exibindo) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t border-sand-200 bg-sand-50/60 px-4 py-2.5 text-xs text-stone-500 sm:px-5">
      <span>
        Exibindo {inteiro.format(exibindo)} de {inteiro.format(total)}
      </span>
      <button onClick={onMais} className="rounded-lg border border-sand-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-sand-50">
        Mostrar mais
      </button>
    </div>
  )
}

const th = 'whitespace-nowrap px-4 py-2.5 text-left text-[13px] font-semibold text-stone-800 first:pl-5 last:pr-5'
const thR = `${th} text-right`
const tdBase = 'px-4 py-3 align-middle first:pl-5 last:pr-5'

// ---------------------------------------------------------------------
// Barra de filtros
// ---------------------------------------------------------------------
function Campo({ rotulo, children, className = '' }: { rotulo: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex min-w-0 items-center gap-2 ${className}`}>
      <span className="w-24 shrink-0 text-sm font-semibold text-stone-800 sm:w-auto">{rotulo}:</span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  )
}

function Seletor({ value, onChange, children, ativoRotulo }: { value: string; onChange: (v: string) => void; children: ReactNode; ativoRotulo?: string }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ativoRotulo}
        className={`h-9 w-full min-w-0 appearance-none rounded-md border bg-white pl-2.5 pr-8 text-sm transition focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)] ${
          value ? 'border-brand-300 font-medium text-brand-900' : 'border-sand-200 text-stone-500 hover:border-sand-300'
        }`}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
    </div>
  )
}

function BarraFiltros({ filtros, setFiltros }: { filtros: Filtros; setFiltros: (f: Filtros) => void }) {
  const { data: periodos } = usePeriodos()
  const { data: circulos } = useCirculos()
  const { data: equipes } = useEquipes()
  const { data: participantes } = useParticipantes()
  const { data: encontreiros } = useEncontreiros()
  const { data: produtos } = useProdutos()
  const { data: fornecedores } = useFornecedores()

  const avancadosAtivos = [filtros.circuloId, filtros.encontristaId, filtros.equipeId, filtros.encontreiroId].filter(Boolean).length
  const [maisAberto, setMaisAberto] = useState(avancadosAtivos > 0)

  const participantesFiltrados = filtros.circuloId ? participantes.filter((p) => p.circulo_id === filtros.circuloId) : participantes
  const encontreirosFiltrados = filtros.equipeId ? encontreiros.filter((e) => e.equipe_id === filtros.equipeId) : encontreiros

  function set<K extends keyof Filtros>(key: K, value: Filtros[K]) {
    setFiltros({ ...filtros, [key]: value })
  }
  // Mesma regra de antes: trocar o tipo de venda limpa os filtros de pessoa/grupo.
  function setTipo(v: CompradorTipo | '') {
    setFiltros({ ...filtros, tipo: v, circuloId: '', encontristaId: '', equipeId: '', encontreiroId: '' })
  }

  // Chips dos filtros ativos (cada um remove só o próprio filtro).
  const chips: { chave: keyof Filtros; rotulo: string }[] = []
  const nome = <T extends { id: string }>(lista: T[], id: string, campo: (t: T) => string) => {
    const x = lista.find((l) => l.id === id)
    return x ? campo(x) : '—'
  }
  if (filtros.periodoId) chips.push({ chave: 'periodoId', rotulo: `Período: ${nome(periodos, filtros.periodoId, (p) => p.nome)}` })
  if (filtros.tipo) chips.push({ chave: 'tipo', rotulo: filtros.tipo === 'encontrista' ? 'Encontristas' : 'Servos' })
  if (filtros.circuloId) chips.push({ chave: 'circuloId', rotulo: `Círculo: ${nome(circulos, filtros.circuloId, (c) => c.nome)}` })
  if (filtros.encontristaId) chips.push({ chave: 'encontristaId', rotulo: nome(participantes, filtros.encontristaId, (p) => p.nome_completo) })
  if (filtros.equipeId) chips.push({ chave: 'equipeId', rotulo: `Equipe: ${nome(equipes, filtros.equipeId, (e) => e.nome)}` })
  if (filtros.encontreiroId) chips.push({ chave: 'encontreiroId', rotulo: nome(encontreiros, filtros.encontreiroId, (e) => e.nome_completo) })
  if (filtros.fornecedorId)
    chips.push({
      chave: 'fornecedorId',
      rotulo: filtros.fornecedorId === 'sem' ? 'Produtos sem fornecedor' : `Fornecedor: ${nome(fornecedores, filtros.fornecedorId, (f) => f.nome)}`,
    })
  if (filtros.produtoId) chips.push({ chave: 'produtoId', rotulo: `Produto: ${nome(produtos, filtros.produtoId, (p) => p.nome)}` })

  function remover(chave: keyof Filtros) {
    if (chave === 'tipo') setTipo('')
    else set(chave, '')
  }

  return (
    <section className={`${superficie} mb-5`} aria-label="Refinar resultados">
      <div className="p-3 sm:p-4">
        <div className="flex flex-col gap-2.5 rounded-lg bg-sand-100/80 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2.5 sm:px-4">
          <Campo rotulo="Período" className="sm:w-60">
            <Seletor value={filtros.periodoId} onChange={(v) => set('periodoId', v)} ativoRotulo="Período">
              <option value="">Todos os períodos</option>
              {periodos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Seletor>
          </Campo>
          <Campo rotulo="Tipo" className="sm:w-52">
            <Seletor value={filtros.tipo} onChange={(v) => setTipo(v as CompradorTipo | '')} ativoRotulo="Tipo de venda">
              <option value="">Venda geral</option>
              <option value="encontrista">Encontristas</option>
              <option value="encontreiro">Servos</option>
            </Seletor>
          </Campo>
          <Campo rotulo="Produto" className="sm:w-64">
            <Seletor value={filtros.produtoId} onChange={(v) => set('produtoId', v)} ativoRotulo="Produto">
              <option value="">Todos os produtos</option>
              {produtos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Seletor>
          </Campo>
          <Campo rotulo="Fornecedor" className="sm:w-64">
            <Seletor value={filtros.fornecedorId} onChange={(v) => set('fornecedorId', v)} ativoRotulo="Fornecedor">
              <option value="">Todos os fornecedores</option>
              <option value="sem">Produtos sem fornecedor</option>
              {fornecedores.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </Seletor>
          </Campo>
          <button
            type="button"
            onClick={() => setMaisAberto((a) => !a)}
            aria-expanded={maisAberto}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition sm:ml-auto ${
              maisAberto || avancadosAtivos ? 'border-brand-300 bg-white text-brand-800' : 'border-sand-200 bg-white text-stone-700 hover:bg-sand-50'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Pessoas e grupos
            {avancadosAtivos > 0 && <span className="rounded-full bg-brand-700 px-1.5 text-[11px] font-semibold text-white">{avancadosAtivos}</span>}
            <ChevronDown className={`h-4 w-4 transition ${maisAberto ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {maisAberto && (
        <div className="mx-3 mb-3 grid grid-cols-1 gap-2.5 rounded-lg bg-sand-100/80 px-3 py-3 sm:mx-4 sm:mb-4 sm:px-4 md:grid-cols-2 xl:grid-cols-4">
          {filtros.tipo !== 'encontreiro' && (
            <>
              <Campo rotulo="Círculo">
                <Seletor value={filtros.circuloId} onChange={(v) => set('circuloId', v)} ativoRotulo="Círculo">
                  <option value="">Todos os círculos</option>
                  {circulos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Seletor>
              </Campo>
              <Campo rotulo="Encontrista">
                <Seletor value={filtros.encontristaId} onChange={(v) => set('encontristaId', v)} ativoRotulo="Encontrista">
                  <option value="">Todos os encontristas</option>
                  {participantesFiltrados.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome_completo}
                    </option>
                  ))}
                </Seletor>
              </Campo>
            </>
          )}
          {filtros.tipo !== 'encontrista' && (
            <>
              <Campo rotulo="Equipe">
                <Seletor value={filtros.equipeId} onChange={(v) => set('equipeId', v)} ativoRotulo="Equipe">
                  <option value="">Todas as equipes</option>
                  {equipes.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.nome}
                    </option>
                  ))}
                </Seletor>
              </Campo>
              <Campo rotulo="Servo">
                <Seletor value={filtros.encontreiroId} onChange={(v) => set('encontreiroId', v)} ativoRotulo="Servo">
                  <option value="">Todos os servos</option>
                  {encontreirosFiltrados.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome_completo}
                    </option>
                  ))}
                </Seletor>
              </Campo>
            </>
          )}
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-sand-100 px-4 py-2.5 sm:px-5">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-stone-400">Ativos</span>
          {chips.map((c) => (
            <span key={c.chave} className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-800 ring-1 ring-inset ring-brand-200">
              <span className="truncate">{c.rotulo}</span>
              <button onClick={() => remover(c.chave)} aria-label={`Remover filtro ${c.rotulo}`} className="rounded-full p-0.5 text-brand-600 hover:bg-brand-100">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button onClick={() => setFiltros(FILTROS_VAZIOS)} className="ml-auto rounded-md px-2 py-1 text-xs font-medium text-stone-500 hover:bg-sand-100 hover:text-stone-800">
            Limpar tudo
          </button>
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------
// Detalhe da DRE: ao clicar num valor, mostra as vendas que o compõem.
// ---------------------------------------------------------------------
type ContaDre = 'receita' | 'cmv' | 'lucro'
interface PedidoDetalhe {
  conta: ContaDre
  tipo: CompradorTipo | ''
  periodoId: string
}
const NOME_CONTA: Record<ContaDre, string> = {
  receita: 'Receita bruta de vendas',
  cmv: 'Custo das mercadorias vendidas (CMV)',
  lucro: 'Lucro bruto',
}

function DetalheDre({
  pedido,
  base,
  filtrosPagina,
  onFechar,
}: {
  pedido: PedidoDetalhe | null
  base: Venda[]
  filtrosPagina: Filtros
  onFechar: () => void
}) {
  const { data: periodos } = usePeriodos()
  const { data: produtos } = useProdutos()
  const { data: fornecedores } = useFornecedores()
  const [f, setF] = useState({ tipo: '' as CompradorTipo | '', periodoId: '', produtoId: '', fornecedorId: '' })
  const [limite, setLimite] = useState(PAGINA)

  useEffect(() => {
    if (!pedido) return
    setF({
      tipo: pedido.tipo,
      periodoId: pedido.periodoId,
      produtoId: filtrosPagina.produtoId,
      fornecedorId: filtrosPagina.fornecedorId,
    })
    setLimite(PAGINA)
  }, [pedido, filtrosPagina.produtoId, filtrosPagina.fornecedorId])

  const linhas = useMemo(() => {
    const filtradas = base.filter((v) => {
      if (f.tipo && v.comprador_tipo !== f.tipo) return false
      if (f.periodoId === 'servos' ? v.periodo_id : f.periodoId && v.periodo_id !== f.periodoId) return false
      if (f.produtoId && v.produto_id !== f.produtoId) return false
      if (f.fornecedorId === 'sem' && v.produtos?.fornecedor_id) return false
      if (f.fornecedorId && f.fornecedorId !== 'sem' && v.produtos?.fornecedor_id !== f.fornecedorId) return false
      return true
    })
    return [...filtradas].sort((a, b) => a.created_at.localeCompare(b.created_at))
  }, [base, f])

  const tot = useMemo(() => calcularDre(linhas), [linhas])
  if (!pedido) return null

  const comprador = (v: Venda) => (v.comprador_tipo === 'encontrista' ? v.participantes?.nome_completo : v.encontreiros?.nome_completo) ?? '—'
  const valorDe = (v: Venda) => {
    const receita = v.quantidade * v.valor_unitario
    const cmv = v.quantidade * v.custo_unitario
    return { receita, cmv, lucro: receita - cmv }
  }
  const destaque = (k: ContaDre) => (pedido.conta === k ? 'bg-brand-50/70 font-semibold text-stone-900' : 'text-stone-600')
  const fornecedorDe = (v: Venda) => v.produtos?.fornecedores?.nome ?? 'Sem fornecedor'

  const linhasExport = () =>
    linhas.map((v) => {
      const x = valorDe(v)
      return {
        Data: dataDaVenda(v),
        Período: periodoCurto(v.periodos?.nome) || '—',
        Produto: v.produtos?.nome ?? '',
        Fornecedor: fornecedorDe(v),
        Comprador: comprador(v),
        Tipo: v.comprador_tipo === 'encontrista' ? 'Encontrista' : ehEquipePais(v.encontreiros?.equipes?.nome) ? 'Pais' : 'Servo',
        Quantidade: v.quantidade,
        Receita: x.receita,
        CMV: x.cmv,
        'Lucro bruto': x.lucro,
      }
    })
  const titulo = `${NOME_CONTA[pedido.conta]} — detalhe`
  const filtroTexto = [
    f.tipo === 'encontrista' ? 'Encontristas' : f.tipo === 'encontreiro' ? 'Servos' : 'Geral',
    f.periodoId === 'servos' ? 'Servos (sem período)' : periodos.find((p) => p.id === f.periodoId)?.nome ?? 'Todos os períodos',
    produtos.find((p) => p.id === f.produtoId)?.nome ?? 'Todos os produtos',
    f.fornecedorId === 'sem' ? 'Sem fornecedor' : fornecedores.find((x) => x.id === f.fornecedorId)?.nome ?? 'Todos os fornecedores',
  ].join(' · ')

  const sel = (valor: string, onChange: (v: string) => void, rotulo: string, filhos: ReactNode) => (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-medium text-stone-500">{rotulo}</span>
      <Seletor value={valor} onChange={onChange} ativoRotulo={rotulo}>
        {filhos}
      </Seletor>
    </label>
  )

  return (
    <Sheet open title={titulo} onClose={onFechar} size="xl">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-sand-100/80 p-3 md:grid-cols-4">
          {sel(f.tipo, (v) => setF({ ...f, tipo: v as CompradorTipo | '' }), 'Venda', (
            <>
              <option value="">Geral</option>
              <option value="encontrista">Encontristas</option>
              <option value="encontreiro">Servos</option>
            </>
          ))}
          {sel(f.periodoId, (v) => setF({ ...f, periodoId: v }), 'Período', (
            <>
              <option value="">Todos os períodos</option>
              {periodos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
              <option value="servos">Servos (sem período)</option>
            </>
          ))}
          {sel(f.produtoId, (v) => setF({ ...f, produtoId: v }), 'Produto', (
            <>
              <option value="">Todos os produtos</option>
              {produtos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </>
          ))}
          {sel(f.fornecedorId, (v) => setF({ ...f, fornecedorId: v }), 'Fornecedor', (
            <>
              <option value="">Todos os fornecedores</option>
              <option value="sem">Produtos sem fornecedor</option>
              {fornecedores.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-card)] border border-sand-200 bg-sand-200">
          {(['receita', 'cmv', 'lucro'] as const).map((k) => (
            <div key={k} className={`bg-white px-3 py-3 ${pedido.conta === k ? 'ring-2 ring-inset ring-brand-300' : ''}`}>
              <p className="text-[10px] font-medium uppercase tracking-wider text-stone-500 sm:text-[11px]">
                {k === 'receita' ? 'Receita' : k === 'cmv' ? '(−) CMV' : '(=) Lucro'}
              </p>
              <p className={`mt-1 truncate text-base font-semibold tabular-nums sm:text-xl ${k === 'cmv' ? 'text-rose-600' : k === 'lucro' ? 'text-emerald-700' : 'text-stone-900'}`}>
                {currency.format(k === 'cmv' ? -tot.cmv : tot[k])}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-stone-500">
            {inteiro.format(linhas.length)} lançamento{linhas.length === 1 ? '' : 's'} · {filtroTexto}
          </p>
          <div className="flex gap-2">
            <BotaoExportar rotulo="Excel" onClick={() => exportar('detalhe-dre.xlsx', 'Detalhe', linhasExport())} />
            <button
              onClick={() =>
                exportarPdf({
                  titulo,
                  subtitulo: filtroTexto,
                  colunas: [
                    { titulo: 'Data' },
                    { titulo: 'Período' },
                    { titulo: 'Produto' },
                    { titulo: 'Comprador' },
                    { titulo: 'Qtd', direita: true },
                    { titulo: 'Receita', direita: true },
                    { titulo: 'CMV', direita: true },
                    { titulo: 'Lucro', direita: true },
                  ],
                  linhas: linhasExport().map((l) => [l.Data, l.Período, l.Produto, `${l.Comprador} (${l.Tipo})`, l.Quantidade, currency.format(l.Receita), currency.format(-l.CMV), currency.format(l['Lucro bruto'])]),
                  totais: ['Total', '', '', '', linhas.reduce((s, v) => s + v.quantidade, 0), currency.format(tot.receita), currency.format(-tot.cmv), currency.format(tot.lucro)],
                })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sand-200 bg-white px-3 text-sm font-medium text-stone-700 shadow-warm-sm transition hover:bg-sand-50"
            >
              <FileText className="h-4 w-4 text-rose-600" /> PDF
            </button>
          </div>
        </div>

        {linhas.length === 0 ? (
          <Vazio texto="Nenhuma venda com esses filtros." />
        ) : (
          <>
            <div className="hidden max-h-[52vh] overflow-auto overscroll-contain rounded-lg border border-sand-200 md:block">
              <table className="w-full text-sm">
                <caption className="sr-only">Vendas que compõem o valor</caption>
                <thead className="sticky top-0 z-[1] bg-sand-100">
                  <tr>
                    <th scope="col" className={th}>Data</th>
                    <th scope="col" className={th}>Produto</th>
                    <th scope="col" className={th}>Comprador</th>
                    <th scope="col" className={thR}>Qtd</th>
                    <th scope="col" className={thR}>Receita</th>
                    <th scope="col" className={thR}>CMV</th>
                    <th scope="col" className={thR}>Lucro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-100">
                  {linhas.slice(0, limite).map((v) => {
                    const x = valorDe(v)
                    return (
                      <tr key={v.id} className="hover:bg-sand-50/80">
                        <td className={`${tdBase} whitespace-nowrap`}>
                          <p className="text-stone-800 tabular-nums">{dataDaVenda(v)}</p>
                          <p className="text-xs text-stone-500">{periodoCurto(v.periodos?.nome) || hora(v.created_at)}</p>
                        </td>
                        <td className={tdBase}>
                          <p className="max-w-56 truncate font-medium text-stone-900">{v.produtos?.nome ?? 'Atualizando…'}</p>
                          <p className="text-xs text-stone-500">{fornecedorDe(v)}</p>
                        </td>
                        <td className={tdBase}>
                          <p className="max-w-48 truncate text-stone-800">{comprador(v)}</p>
                          <div className="mt-0.5"><BadgeTipo tipo={v.comprador_tipo} pais={ehEquipePais(v.encontreiros?.equipes?.nome)} /></div>
                        </td>
                        <td className={`${tdBase} text-right tabular-nums text-stone-700`}>{v.quantidade}</td>
                        <td className={`${tdBase} text-right tabular-nums ${destaque('receita')}`}>{currency.format(x.receita)}</td>
                        <td className={`${tdBase} text-right tabular-nums ${destaque('cmv')}`}>{currency.format(-x.cmv)}</td>
                        <td className={`${tdBase} text-right tabular-nums ${destaque('lucro')}`}>{currency.format(x.lucro)}</td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="sticky bottom-0">
                  <tr className="bg-sand-100 font-semibold">
                    <td colSpan={3} className={`${tdBase} text-sm text-stone-800`}>Total</td>
                    <td className={`${tdBase} text-right tabular-nums`}>{inteiro.format(linhas.reduce((s, v) => s + v.quantidade, 0))}</td>
                    <td className={`${tdBase} text-right tabular-nums`}>{currency.format(tot.receita)}</td>
                    <td className={`${tdBase} text-right tabular-nums text-rose-600`}>{currency.format(-tot.cmv)}</td>
                    <td className={`${tdBase} text-right tabular-nums text-emerald-700`}>{currency.format(tot.lucro)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <ul className="divide-y divide-sand-100 rounded-lg border border-sand-200 md:hidden">
              {linhas.slice(0, limite).map((v) => {
                const x = valorDe(v)
                const valor = x[pedido.conta] * (pedido.conta === 'cmv' ? -1 : 1)
                return (
                  <li key={v.id} className="px-3 py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 text-sm font-medium leading-snug text-stone-900">
                        <span className="text-stone-400">{v.quantidade}×</span> {v.produtos?.nome ?? 'Atualizando…'}
                      </p>
                      <p className={`shrink-0 text-sm font-semibold tabular-nums ${pedido.conta === 'cmv' ? 'text-rose-600' : pedido.conta === 'lucro' ? 'text-emerald-700' : 'text-stone-900'}`}>
                        {currency.format(valor)}
                      </p>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-stone-500">
                      {comprador(v)} · {dataDaVenda(v)} {periodoCurto(v.periodos?.nome) || hora(v.created_at)} · {fornecedorDe(v)}
                    </p>
                  </li>
                )
              })}
            </ul>
            {linhas.length > limite && (
              <button onClick={() => setLimite((l) => l + PAGINA)} className="self-center rounded-lg border border-sand-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-sand-50">
                Mostrar mais ({inteiro.format(linhas.length - limite)} restantes)
              </button>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------
export function RelatoriosPage({ abaInicial = 'estoque' }: { abaInicial?: AbaRelatorio }) {
  const [aba, setAba] = useState<Aba>(abaInicial)
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS)
  const { data: estoque, loading } = useEstoque()
  const { data: vendasTodas, remove: removerVenda } = useVendas()
  const { isAdmin } = usePermissoes()
  const toast = useToast()
  const [apagar, setApagar] = useState<Venda | null>(null)
  const [editar, setEditar] = useState<Venda | null>(null)
  const [limite, setLimite] = useState(PAGINA)
  const [visaoDre, setVisaoDre] = useState<'geral' | 'encontristas' | 'servos'>('geral')
  const [detalhe, setDetalhe] = useState<PedidoDetalhe | null>(null)

  useEffect(() => setLimite(PAGINA), [filtros, aba])

  // Linha de contexto dos painéis (mostra os filtros aplicados).
  const { data: periodosL } = usePeriodos()
  const { data: produtosL } = useProdutos()
  const { data: circulosL } = useCirculos()
  const { data: equipesL } = useEquipes()
  const { data: participantesL } = useParticipantes()
  const { data: encontreirosL } = useEncontreiros()
  const { data: fornecedoresL } = useFornecedores()
  const contexto = useMemo<[string, string][]>(() => {
    const ctx: [string, string][] = [
      ['Período', periodosL.find((x) => x.id === filtros.periodoId)?.nome ?? 'Todos'],
      ['Tipo', filtros.tipo === 'encontrista' ? 'Encontristas' : filtros.tipo === 'encontreiro' ? 'Servos' : 'Venda geral'],
      ['Produto', produtosL.find((x) => x.id === filtros.produtoId)?.nome ?? 'Todos'],
    ]
    if (filtros.fornecedorId)
      ctx.push(['Fornecedor', filtros.fornecedorId === 'sem' ? 'Sem fornecedor' : fornecedoresL.find((x) => x.id === filtros.fornecedorId)?.nome ?? '—'])
    if (filtros.circuloId) ctx.push(['Círculo', circulosL.find((x) => x.id === filtros.circuloId)?.nome ?? '—'])
    if (filtros.encontristaId) ctx.push(['Encontrista', participantesL.find((x) => x.id === filtros.encontristaId)?.nome_completo ?? '—'])
    if (filtros.equipeId) ctx.push(['Equipe', equipesL.find((x) => x.id === filtros.equipeId)?.nome ?? '—'])
    if (filtros.encontreiroId) ctx.push(['Servo', encontreirosL.find((x) => x.id === filtros.encontreiroId)?.nome_completo ?? '—'])
    return ctx
  }, [filtros, periodosL, produtosL, circulosL, equipesL, participantesL, encontreirosL, fornecedoresL])

  const vendasFiltradas = useMemo(() => aplicarFiltros(vendasTodas, filtros), [vendasTodas, filtros])
  const baseDetalhe = useMemo(
    () => aplicarFiltros(vendasTodas, { ...filtros, tipo: '', periodoId: '', produtoId: '', fornecedorId: '' }),
    [vendasTodas, filtros],
  )

  // ---- Vendas
  const resumoVendas = useMemo(() => {
    let total = 0
    let itens = 0
    let encontristas = 0
    let servos = 0
    let pais = 0
    const compradores = new Set<string>()
    for (const v of vendasFiltradas) {
      const valor = v.quantidade * v.valor_unitario
      total += valor
      itens += v.quantidade
      if (v.comprador_tipo === 'encontrista') encontristas += valor
      else if (ehEquipePais(v.encontreiros?.equipes?.nome)) pais += valor
      else servos += valor
      const id = v.encontrista_id ?? v.encontreiro_id
      if (id) compradores.add(`${v.comprador_tipo}:${id}`)
    }
    return { total, itens, lancamentos: vendasFiltradas.length, compradores: compradores.size, encontristas, servos, pais }
  }, [vendasFiltradas])

  // Evolução por horário de registro (soma das vendas de cada hora).
  const evolucao = useMemo(() => {
    const mapa = new Map<string, { rotulo: string; valores: number[] }>()
    const ordenadas = [...vendasFiltradas].sort((a, b) => a.created_at.localeCompare(b.created_at))
    for (const v of ordenadas) {
      const d = new Date(v.created_at)
      const chave = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`
      const rotulo = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}h`
      const item = mapa.get(chave) ?? { rotulo, valores: [0, 0] }
      item.valores[v.comprador_tipo === 'encontrista' ? 0 : 1] += v.quantidade * v.valor_unitario
      mapa.set(chave, item)
    }
    return [...mapa.values()]
  }, [vendasFiltradas])

  // ---- Estoque (mesma regra: só produtos com controle de estoque)
  const estoqueComValores = useMemo(() => {
    const vendidoFiltrado = new Map<string, number>()
    for (const v of vendasFiltradas) {
      vendidoFiltrado.set(v.produto_id, (vendidoFiltrado.get(v.produto_id) ?? 0) + v.quantidade)
    }
    return estoque
      .filter((p) => !semControleEstoque(p))
      .filter((p) => {
        if (filtros.fornecedorId === 'sem') return !p.fornecedor_id
        if (filtros.fornecedorId) return p.fornecedor_id === filtros.fornecedorId
        return true
      })
      .filter((p) => !filtros.produtoId || p.id === filtros.produtoId)
      .map((p) => {
        const qtdVendidaFiltrada = vendidoFiltrado.get(p.id) ?? 0
        return {
          ...p,
          qtdVendidaFiltrada,
          valorInicial: p.estoque_inicial * p.valor_compra,
          valorVendido: qtdVendidaFiltrada * p.valor_compra,
          valorAtual: p.estoque_atual * p.valor_compra,
        }
      })
  }, [estoque, vendasFiltradas, filtros.fornecedorId, filtros.produtoId])

  const totaisEstoque = useMemo(
    () =>
      estoqueComValores.reduce(
        (t, p) => ({
          inicial: t.inicial + p.valorInicial,
          vendido: t.vendido + p.valorVendido,
          atual: t.atual + p.valorAtual,
          saldo: t.saldo + p.estoque_atual,
          zerados: t.zerados + (p.estoque_atual <= 0 ? 1 : 0),
        }),
        { inicial: 0, vendido: 0, atual: 0, saldo: 0, zerados: 0 },
      ),
    [estoqueComValores],
  )

  // ---- Produtos
  const produtosAgregados = useMemo(() => {
    const mapa = new Map<string, { nome: string; quantidade: number; receita: number; custo: number }>()
    for (const v of vendasFiltradas) {
      const nome = v.produtos?.nome ?? 'Atualizando…'
      const atual = mapa.get(v.produto_id) ?? { nome, quantidade: 0, receita: 0, custo: 0 }
      atual.quantidade += v.quantidade
      atual.receita += v.quantidade * v.valor_unitario
      atual.custo += v.quantidade * v.custo_unitario
      mapa.set(v.produto_id, atual)
    }
    return [...mapa.values()].sort((a, b) => b.receita - a.receita)
  }, [vendasFiltradas])

  // ---- DRE
  const dre = useMemo(() => {
    const geral = calcularDre(vendasFiltradas)
    const encontristas = calcularDre(vendasFiltradas.filter((v) => v.comprador_tipo === 'encontrista'))
    const servos = calcularDre(vendasFiltradas.filter((v) => v.comprador_tipo === 'encontreiro'))
    const porPeriodo = new Map<string, { id: string; nome: string; receita: number; cmv: number }>()
    for (const v of vendasFiltradas) {
      // Venda para servo não tem período: aparece numa linha "Servos".
      const chave = v.periodo_id ?? 'servos'
      const nome = v.periodo_id ? (v.periodos?.nome ?? 'Período removido') : 'Servos'
      const atual = porPeriodo.get(chave) ?? { id: chave, nome, receita: 0, cmv: 0 }
      atual.receita += v.quantidade * v.valor_unitario
      atual.cmv += v.quantidade * v.custo_unitario
      porPeriodo.set(chave, atual)
    }
    const ordem = (nome: string) => {
      if (nome === 'Servos') return 1e6
      const p = periodosL.find((x) => x.nome === nome)
      return p ? p.ordem : 1e5
    }
    return { geral, encontristas, servos, porPeriodo: [...porPeriodo.values()].sort((a, b) => ordem(a.nome) - ordem(b.nome)) }
  }, [vendasFiltradas, periodosL])

  async function confirmarApagar() {
    if (!apagar) return
    const ok = await removerVenda(apagar.id)
    setApagar(null)
    if (ok) toast.success('Venda excluída.')
    else toast.error('Não foi possível excluir. Só o administrador pode excluir vendas.')
  }

  const comprador = (v: Venda) => (v.comprador_tipo === 'encontrista' ? v.participantes?.nome_completo : v.encontreiros?.nome_completo) ?? '—'
  const abaAtual = ABAS.find((a) => a.id === aba)!

  // ---------------- exportações (mesmos dados de antes) ----------------
  const exportarVendas = () =>
    exportar(
      'relatorio-vendas.xlsx',
      'Vendas',
      vendasFiltradas.map((v) => ({
        Data: dataDaVenda(v),
        Hora: hora(v.created_at),
        Período: periodoCurto(v.periodos?.nome),
        Produto: v.produtos?.nome ?? '',
        Comprador: comprador(v),
        Tipo: v.comprador_tipo === 'encontrista' ? 'Encontrista' : ehEquipePais(v.encontreiros?.equipes?.nome) ? 'Pais' : 'Servo',
        'Círculo/Equipe': v.comprador_tipo === 'encontrista' ? v.participantes?.circulos?.nome ?? '' : v.encontreiros?.equipes?.nome ?? '',
        Vendedor: v.vendedores?.nome ?? '',
        Quantidade: v.quantidade,
        'Valor Unitário': v.valor_unitario,
        Subtotal: v.quantidade * v.valor_unitario,
      })),
    )
  const exportarEstoque = () =>
    exportar(
      'relatorio-estoque.xlsx',
      'Estoque',
      estoqueComValores.map((p) => ({
        Produto: p.nome,
        Fornecedor: p.fornecedores?.nome ?? '',
        'Quantidade Inicial': p.estoque_inicial,
        'Quantidade Vendida': p.qtdVendidaFiltrada,
        'Saldo Atual': p.estoque_atual,
        'Valor Inicial (custo)': p.valorInicial,
        'Valor Vendido (custo)': p.valorVendido,
        'Valor Atual (custo)': p.valorAtual,
      })),
    )
  const exportarProdutos = () =>
    exportar(
      'relatorio-produtos.xlsx',
      'Produtos',
      produtosAgregados.map((p) => ({
        Produto: p.nome,
        'Quantidade Vendida': p.quantidade,
        Receita: p.receita,
        Custo: p.custo,
        Margem: p.receita - p.custo,
      })),
    )
  const exportarDre = () =>
    exportar('dre.xlsx', 'DRE', [
      { Linha: 'GERAL', Valor: '' },
      { Linha: 'Receita Bruta de Vendas', Valor: dre.geral.receita },
      { Linha: '(-) CMV', Valor: -dre.geral.cmv },
      { Linha: '(=) Lucro Bruto', Valor: dre.geral.lucro },
      { Linha: '', Valor: '' },
      { Linha: 'ENCONTRISTAS', Valor: '' },
      { Linha: 'Receita Bruta de Vendas', Valor: dre.encontristas.receita },
      { Linha: '(-) CMV', Valor: -dre.encontristas.cmv },
      { Linha: '(=) Lucro Bruto', Valor: dre.encontristas.lucro },
      { Linha: '', Valor: '' },
      { Linha: 'SERVOS', Valor: '' },
      { Linha: 'Receita Bruta de Vendas', Valor: dre.servos.receita },
      { Linha: '(-) CMV', Valor: -dre.servos.cmv },
      { Linha: '(=) Lucro Bruto', Valor: dre.servos.lucro },
      { Linha: '', Valor: '' },
      { Linha: 'POR PERÍODO (receita)', Valor: '' },
      ...dre.porPeriodo.map((p) => ({ Linha: p.nome, Valor: p.receita })),
    ])

  return (
    <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      {/* REGIÃO 1 — Cabeçalho */}
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-600">Central de relatórios</p>
          <h2 className="mt-0.5 text-2xl font-semibold tracking-tight text-stone-900 sm:text-[28px]">Relatórios</h2>
          <p className="mt-0.5 text-sm text-stone-500">Estoque, vendas, produtos e DRE · atualizado em tempo real</p>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-sand-200 bg-white px-3 py-1.5 text-xs text-stone-600 shadow-warm-sm sm:flex">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          {inteiro.format(vendasTodas.length)} lançamentos no total
        </div>
      </header>

      {/* REGIÃO 2 — Navegação */}
      <nav className="mb-5 border-b border-sand-200" aria-label="Relatórios">
        <div role="tablist" className="no-scrollbar -mb-px grid grid-cols-5 sm:flex sm:gap-6">
          {ABAS.map((a) => {
            const Icone = a.icone
            const ativo = aba === a.id
            return (
              <button
                key={a.id}
                role="tab"
                aria-selected={ativo}
                aria-pressed={ativo}
                onClick={() => setAba(a.id)}
                className={`group flex flex-col items-center gap-1 border-b-2 px-1 pb-2.5 pt-1 text-xs font-semibold transition sm:flex-row sm:gap-2 sm:px-0.5 sm:text-sm ${
                  ativo ? 'border-brand-700 text-brand-800' : 'border-transparent text-stone-500 hover:border-sand-300 hover:text-stone-800'
                }`}
              >
                <Icone className={`h-4 w-4 ${ativo ? 'text-brand-600' : 'text-stone-400 group-hover:text-stone-600'}`} />
                {a.label}
              </button>
            )
          })}
        </div>
      </nav>

      {/* REGIÃO 3 — Filtros */}
      <BarraFiltros filtros={filtros} setFiltros={setFiltros} />

      {/* REGIÃO 4 — Resultados */}
      <div className="flex flex-col gap-4" role="tabpanel" aria-label={abaAtual.label}>
        {/* ============================ VENDAS ============================ */}
        {aba === 'vendas' && (
          <>
            <FaixaKpi>
              <Kpi rotulo="Total vendido" valor={currency.format(resumoVendas.total)} icone={<Layers className="h-3.5 w-3.5" />} />
              <Kpi rotulo="Itens vendidos" valor={inteiro.format(resumoVendas.itens)} detalhe="soma das quantidades" />
              <Kpi rotulo="Lançamentos" valor={inteiro.format(resumoVendas.lancamentos)} detalhe="linhas de venda registradas" />
              <Kpi
                rotulo="Compradores"
                valor={inteiro.format(resumoVendas.compradores)}
                detalhe={resumoVendas.compradores ? `média ${currency.format(resumoVendas.total / resumoVendas.compradores)} por pessoa` : 'nenhum'}
              />
            </FaixaKpi>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
              <Grafico titulo="Evolução das vendas" contexto={[['Base', 'receita por horário de registro']]} className="lg:col-span-3">
                <Linhas
                  pontos={evolucao}
                  series={[
                    { nome: 'Encontristas', cor: '#c2652a' },
                    { nome: 'Servos', cor: '#5fc4a6' },
                  ]}
                />
              </Grafico>
              <Grafico titulo="Receita por período" contexto={[['Tipo', contexto[1][1]]]} className="lg:col-span-2">
                {resumoVendas.total > 0 && (
                  <div className="mb-4">
                    <div className="mb-2 flex h-2 overflow-hidden rounded-full bg-sand-100">
                      <div className="h-full bg-[#c2652a]" style={{ width: `${(resumoVendas.encontristas / resumoVendas.total) * 100}%` }} />
                      <div className="h-full bg-[#5fc4a6]" style={{ width: `${(resumoVendas.servos / resumoVendas.total) * 100}%` }} />
                      <div className="h-full bg-violet-400" style={{ width: `${(resumoVendas.pais / resumoVendas.total) * 100}%` }} />
                    </div>
                    <div className="flex justify-between text-xs text-stone-600 tabular-nums">
                      <span>Encontristas {pct((resumoVendas.encontristas / resumoVendas.total) * 100)}</span>
                      <span>Servos {pct((resumoVendas.servos / resumoVendas.total) * 100)}</span>
                      {resumoVendas.pais > 0 && <span>Pais {pct((resumoVendas.pais / resumoVendas.total) * 100)}</span>}
                    </div>
                  </div>
                )}
                <Barras cor="bg-stone-600" itens={dre.porPeriodo.map((p) => ({ rotulo: p.nome, valor: p.receita }))} />
              </Grafico>
            </div>

            <Resultados
              titulo={filtros.tipo === 'encontrista' ? 'Vendas para encontristas' : filtros.tipo === 'encontreiro' ? 'Vendas para servos' : 'Todas as vendas'}
              contexto={contexto}
              subtitulo={`${inteiro.format(vendasFiltradas.length)} lançamento${vendasFiltradas.length === 1 ? '' : 's'} · ${currency.format(resumoVendas.total)}`}
              acoes={<BotaoExportar onClick={exportarVendas} />}
              rodape={<MostrarMais total={vendasFiltradas.length} exibindo={limite} onMais={() => setLimite((l) => l + PAGINA)} />}
            >
              {loading ? (
                <Carregando />
              ) : vendasFiltradas.length === 0 ? (
                <Vazio />
              ) : (
                <>
                  {/* Computador: tabela */}
                  <div className="hidden max-h-[70vh] overflow-auto overscroll-contain md:block">
                    <table className="w-full text-sm">
                      <caption className="sr-only">Lançamentos de venda conforme os filtros</caption>
                      <thead className="sticky top-0 z-[1] bg-sand-100">
                        <tr>
                          <th scope="col" className={th}>Produto</th>
                          <th scope="col" className={th}>Comprador</th>
                          <th scope="col" className={th}>Círculo / Equipe</th>
                          <th scope="col" className={th}>Data · Período</th>
                          <th scope="col" className={thR}>Qtd</th>
                          <th scope="col" className={thR}>Subtotal</th>
                          {isAdmin && <th scope="col" className="w-10"><span className="sr-only">Ações</span></th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sand-100">
                        {vendasFiltradas.slice(0, limite).map((v) => (
                          <tr key={v.id} className="group transition hover:bg-sand-50/80">
                            <td className={tdBase}>
                              <p className="max-w-64 truncate font-medium text-stone-900" title={v.produtos?.nome}>{v.produtos?.nome ?? 'Atualizando…'}</p>
                              <p className="text-xs text-stone-500 tabular-nums">{currency.format(v.valor_unitario)} / un.</p>
                            </td>
                            <td className={tdBase}>
                              <p className="max-w-56 truncate text-stone-800" title={comprador(v)}>{comprador(v)}</p>
                              <div className="mt-0.5"><BadgeTipo tipo={v.comprador_tipo} pais={ehEquipePais(v.encontreiros?.equipes?.nome)} /></div>
                            </td>
                            <td className={tdBase}><BadgeGrupo v={v} /></td>
                            <td className={`${tdBase} whitespace-nowrap`}>
                              <p className="text-stone-800 tabular-nums">{dataDaVenda(v)}</p>
                              <p className="text-xs text-stone-500">{periodoCurto(v.periodos?.nome) || hora(v.created_at)}</p>
                            </td>
                            <td className={`${tdBase} text-right text-stone-700 tabular-nums`}>{v.quantidade}</td>
                            <td className={`${tdBase} text-right font-semibold text-stone-900 tabular-nums`}>{currency.format(v.quantidade * v.valor_unitario)}</td>
                            {isAdmin && (
                              <td className="w-20 whitespace-nowrap px-2 text-right">
                                <button
                                  onClick={() => setEditar(v)}
                                  title="Editar venda"
                                  aria-label={`Editar venda de ${v.produtos?.nome ?? 'produto'}`}
                                  className="rounded-lg p-1.5 text-stone-300 opacity-60 transition hover:bg-sand-100 hover:text-stone-700 group-hover:opacity-100"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => setApagar(v)}
                                  title="Excluir venda"
                                  aria-label={`Excluir venda de ${v.produtos?.nome ?? 'produto'}`}
                                  className="rounded-lg p-1.5 text-stone-300 opacity-60 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="sticky bottom-0">
                        <tr className="bg-sand-100">
                          <td colSpan={4} className={`${tdBase} text-right text-sm font-semibold text-stone-800`}>Total filtrado</td>
                          <td className={`${tdBase} text-right font-semibold text-stone-900 tabular-nums`}>{inteiro.format(resumoVendas.itens)}</td>
                          <td className={`${tdBase} text-right text-base font-bold text-stone-900 tabular-nums`}>{currency.format(resumoVendas.total)}</td>
                          {isAdmin && <td />}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  {/* Celular: cartões compactos */}
                  <ul className="divide-y divide-sand-100 md:hidden">
                    {vendasFiltradas.slice(0, limite).map((v) => (
                      <li key={v.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <p className="min-w-0 font-medium leading-snug text-stone-900">{v.produtos?.nome ?? 'Atualizando…'}</p>
                          <p className="shrink-0 font-semibold text-stone-900 tabular-nums">{currency.format(v.quantidade * v.valor_unitario)}</p>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-3 text-xs text-stone-500">
                          <span className="min-w-0 truncate">{comprador(v)}</span>
                          <span className="shrink-0 tabular-nums">
                            {v.quantidade} × {currency.format(v.valor_unitario)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <BadgeTipo tipo={v.comprador_tipo} pais={ehEquipePais(v.encontreiros?.equipes?.nome)} />
                          <BadgeGrupo v={v} />
                          <span className="text-xs text-stone-500 tabular-nums">
                            {dataDaVenda(v)} · {periodoCurto(v.periodos?.nome) || hora(v.created_at)}
                          </span>
                          {isAdmin && (
                            <span className="ml-auto flex">
                              <button
                                onClick={() => setEditar(v)}
                                aria-label={`Editar venda de ${v.produtos?.nome ?? 'produto'}`}
                                className="rounded-lg p-1.5 text-stone-400 hover:bg-sand-100 hover:text-stone-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setApagar(v)}
                                aria-label={`Excluir venda de ${v.produtos?.nome ?? 'produto'}`}
                                className="rounded-lg p-1.5 text-stone-300 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Resultados>
          </>
        )}

        {/* ============================ ESTOQUE ============================ */}
        {aba === 'vendedores' && <RelatorioVendedores vendas={vendasFiltradas} />}

        {aba === 'estoque' && (
          <>
            <FaixaKpi>
              <Kpi rotulo="Estoque inicial (custo)" valor={currency.format(totaisEstoque.inicial)} />
              <Kpi rotulo="Vendido (custo)" valor={currency.format(totaisEstoque.vendido)} detalhe="conforme filtros" />
              <Kpi rotulo="Estoque atual (custo)" valor={currency.format(totaisEstoque.atual)} tom={totaisEstoque.atual < 0 ? 'negativo' : undefined} />
              <Kpi
                rotulo="Unidades em estoque"
                valor={inteiro.format(totaisEstoque.saldo)}
                detalhe={totaisEstoque.zerados ? `${totaisEstoque.zerados} produto(s) zerado(s) ou negativo(s)` : 'nenhum produto zerado'}
                tom={totaisEstoque.saldo < 0 ? 'negativo' : undefined}
              />
            </FaixaKpi>

            <Resultados
              titulo="Estoque por produto"
              contexto={contexto}
              subtitulo={`${estoqueComValores.length} produto(s) com controle de estoque · valores a custo`}
              acoes={<BotaoExportar onClick={exportarEstoque} />}
            >
              {loading ? (
                <Carregando />
              ) : estoqueComValores.length === 0 ? (
                <Vazio texto="Nenhum produto com controle de estoque." />
              ) : (
                <>
                  <div className="hidden max-h-[70vh] overflow-auto overscroll-contain md:block">
                    <table className="w-full text-sm">
                      <caption className="sr-only">Saldos de estoque por produto</caption>
                      <thead className="sticky top-0 z-[1] bg-sand-100">
                        <tr>
                          <th scope="col" className={th}>Produto</th>
                          <th scope="col" className={thR}>Inicial</th>
                          <th scope="col" className={thR}>Vendido</th>
                          <th scope="col" className={thR}>Saldo</th>
                          <th scope="col" className={thR}>Valor inicial</th>
                          <th scope="col" className={thR}>Valor vendido</th>
                          <th scope="col" className={thR}>Valor atual</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sand-100">
                        {estoqueComValores.map((p) => {
                          const negativo = p.estoque_atual < 0
                          const giro = p.estoque_inicial > 0 ? Math.min(100, ((p.estoque_inicial - p.estoque_atual) / p.estoque_inicial) * 100) : 0
                          return (
                            <tr key={p.id} className={`transition ${negativo ? 'bg-rose-50/60' : 'hover:bg-sand-50/80'}`}>
                              <td className={tdBase}>
                                <p className="font-medium text-stone-900">{p.nome}</p>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className="text-xs text-stone-500">{p.fornecedores?.nome ?? 'Sem fornecedor'}</span>
                                  <span className="h-1 w-20 overflow-hidden rounded-full bg-sand-100" title={`${Math.round(giro)}% vendido`}>
                                    <span className={`block h-full rounded-full ${negativo ? 'bg-rose-500' : 'bg-brand-500'}`} style={{ width: `${giro}%` }} />
                                  </span>
                                </div>
                              </td>
                              <td className={`${tdBase} text-right text-stone-600 tabular-nums`}>{p.estoque_inicial}</td>
                              <td className={`${tdBase} text-right text-stone-600 tabular-nums`}>{p.qtdVendidaFiltrada}</td>
                              <td className={`${tdBase} text-right`}>
                                <span
                                  className={`inline-flex min-w-10 justify-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                                    negativo ? 'bg-rose-600 text-white' : p.estoque_atual === 0 ? 'bg-sand-100 text-stone-500' : 'bg-sand-100 text-stone-800'
                                  }`}
                                >
                                  {p.estoque_atual}
                                </span>
                              </td>
                              <td className={`${tdBase} text-right text-stone-600 tabular-nums`}>{currency.format(p.valorInicial)}</td>
                              <td className={`${tdBase} text-right text-stone-600 tabular-nums`}>{currency.format(p.valorVendido)}</td>
                              <td className={`${tdBase} text-right font-semibold tabular-nums ${negativo ? 'text-rose-600' : 'text-stone-900'}`}>{currency.format(p.valorAtual)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                      <tfoot className="sticky bottom-0">
                        <tr className="bg-sand-100">
                          <td className={`${tdBase} text-sm font-semibold text-stone-800`}>Totais</td>
                          <td colSpan={2} />
                          <td className={`${tdBase} text-right font-semibold tabular-nums`}>{inteiro.format(totaisEstoque.saldo)}</td>
                          <td className={`${tdBase} text-right font-semibold tabular-nums`}>{currency.format(totaisEstoque.inicial)}</td>
                          <td className={`${tdBase} text-right font-semibold tabular-nums`}>{currency.format(totaisEstoque.vendido)}</td>
                          <td className={`${tdBase} text-right text-base font-bold tabular-nums`}>{currency.format(totaisEstoque.atual)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <ul className="divide-y divide-sand-100 md:hidden">
                    {estoqueComValores.map((p) => {
                      const negativo = p.estoque_atual < 0
                      return (
                        <li key={p.id} className={`px-4 py-3 ${negativo ? 'bg-rose-50/60' : ''}`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium leading-snug text-stone-900">{p.nome}</p>
                              <p className="text-xs text-stone-500">{p.fornecedores?.nome ?? 'Sem fornecedor'}</p>
                            </div>
                            <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${negativo ? 'bg-rose-600 text-white' : 'bg-sand-100 text-stone-800'}`}>
                              saldo {p.estoque_atual}
                            </span>
                          </div>
                          <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                            {(
                              [
                                ['Inicial', `${p.estoque_inicial} un.`, currency.format(p.valorInicial)],
                                ['Vendido', `${p.qtdVendidaFiltrada} un.`, currency.format(p.valorVendido)],
                                ['Atual', `${p.estoque_atual} un.`, currency.format(p.valorAtual)],
                              ] as const
                            ).map(([r, q, v]) => (
                              <div key={r} className="rounded-lg bg-sand-50 px-1.5 py-1.5">
                                <dt className="text-[10px] font-medium uppercase tracking-wider text-stone-500">{r}</dt>
                                <dd className="text-xs font-semibold text-stone-900 tabular-nums">{q}</dd>
                                <dd className="text-[11px] text-stone-500 tabular-nums">{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </Resultados>
          </>
        )}

        {/* ============================ PRODUTOS ============================ */}
        {aba === 'produtos' && (
          <>
            <FaixaKpi>
              <Kpi rotulo="Receita" valor={currency.format(dre.geral.receita)} />
              <Kpi rotulo="Custo (CMV)" valor={currency.format(dre.geral.cmv)} />
              <Kpi rotulo="Margem" valor={currency.format(dre.geral.lucro)} tom="positivo" />
              <Kpi rotulo="Margem %" valor={dre.geral.receita > 0 ? pct((dre.geral.lucro / dre.geral.receita) * 100) : '—'} detalhe={`${produtosAgregados.length} produto(s) vendidos`} />
            </FaixaKpi>

            <Resultados
              titulo="Desempenho por produto"
              contexto={contexto}
              subtitulo="Ordenado por receita · participação sobre o total filtrado"
              acoes={<BotaoExportar onClick={exportarProdutos} />}
            >
              {produtosAgregados.length === 0 ? (
                <Vazio />
              ) : (
                <>
                  <div className="hidden max-h-[70vh] overflow-auto overscroll-contain md:block">
                    <table className="w-full text-sm">
                      <caption className="sr-only">Receita, custo e margem por produto</caption>
                      <thead className="sticky top-0 z-[1] bg-sand-100">
                        <tr>
                          <th scope="col" className={`${th} w-12`}>#</th>
                          <th scope="col" className={th}>Produto</th>
                          <th scope="col" className={thR}>Qtd</th>
                          <th scope="col" className={thR}>Receita</th>
                          <th scope="col" className={thR}>Custo</th>
                          <th scope="col" className={thR}>Margem</th>
                          <th scope="col" className={thR}>Margem %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sand-100">
                        {produtosAgregados.map((p, i) => {
                          const part = dre.geral.receita > 0 ? (p.receita / dre.geral.receita) * 100 : 0
                          return (
                            <tr key={p.nome} className="transition hover:bg-sand-50/80">
                              <td className={`${tdBase} text-xs font-semibold text-stone-400 tabular-nums`}>{i + 1}</td>
                              <td className={tdBase}>
                                <p className="font-medium text-stone-900">{p.nome}</p>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className="h-1 w-28 overflow-hidden rounded-full bg-sand-100">
                                    <span className="block h-full rounded-full bg-brand-500" style={{ width: `${part}%` }} />
                                  </span>
                                  <span className="text-xs text-stone-500 tabular-nums">{pct(part)} da receita</span>
                                </div>
                              </td>
                              <td className={`${tdBase} text-right text-stone-700 tabular-nums`}>{p.quantidade}</td>
                              <td className={`${tdBase} text-right font-medium text-stone-900 tabular-nums`}>{currency.format(p.receita)}</td>
                              <td className={`${tdBase} text-right text-stone-600 tabular-nums`}>{currency.format(p.custo)}</td>
                              <td className={`${tdBase} text-right font-semibold text-emerald-700 tabular-nums`}>{currency.format(p.receita - p.custo)}</td>
                              <td className={`${tdBase} text-right text-stone-600 tabular-nums`}>{p.receita > 0 ? pct(((p.receita - p.custo) / p.receita) * 100) : '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                      <tfoot className="sticky bottom-0">
                        <tr className="bg-sand-100">
                          <td colSpan={2} className={`${tdBase} text-sm font-semibold text-stone-800`}>Totais</td>
                          <td className={`${tdBase} text-right font-semibold tabular-nums`}>{inteiro.format(resumoVendas.itens)}</td>
                          <td className={`${tdBase} text-right font-semibold tabular-nums`}>{currency.format(dre.geral.receita)}</td>
                          <td className={`${tdBase} text-right font-semibold tabular-nums`}>{currency.format(dre.geral.cmv)}</td>
                          <td className={`${tdBase} text-right text-base font-bold text-emerald-700 tabular-nums`}>{currency.format(dre.geral.lucro)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <ul className="divide-y divide-sand-100 md:hidden">
                    {produtosAgregados.map((p, i) => {
                      const part = dre.geral.receita > 0 ? (p.receita / dre.geral.receita) * 100 : 0
                      return (
                        <li key={p.nome} className="px-4 py-3">
                          <div className="flex items-start justify-between gap-3">
                            <p className="min-w-0 font-medium leading-snug text-stone-900">
                              <span className="mr-1.5 text-xs font-semibold text-stone-400">{i + 1}.</span>
                              {p.nome}
                            </p>
                            <p className="shrink-0 font-semibold text-stone-900 tabular-nums">{currency.format(p.receita)}</p>
                          </div>
                          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sand-100">
                            <div className="h-full rounded-full bg-brand-500" style={{ width: `${part}%` }} />
                          </div>
                          <div className="mt-1.5 flex justify-between text-xs text-stone-500 tabular-nums">
                            <span>{p.quantidade} un. · custo {currency.format(p.custo)}</span>
                            <span className="font-medium text-emerald-700">margem {currency.format(p.receita - p.custo)}</span>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </Resultados>
          </>
        )}

        {/* ============================ DRE ============================ */}
        {aba === 'dre' && (
          <>
            <FaixaKpi colunas={3}>
              <Kpi rotulo="Receita bruta" valor={currency.format(dre.geral.receita)} />
              <Kpi rotulo="(−) CMV" valor={currency.format(-dre.geral.cmv)} tom="negativo" />
              <Kpi
                rotulo="(=) Lucro bruto"
                valor={currency.format(dre.geral.lucro)}
                tom="positivo"
                detalhe={dre.geral.receita > 0 ? `margem bruta ${pct((dre.geral.lucro / dre.geral.receita) * 100)}` : undefined}
              />
            </FaixaKpi>

            <Resultados
              titulo="Demonstração do Resultado"
              contexto={contexto}
              subtitulo="Clique em qualquer valor para ver as vendas que o compõem · AV% = participação sobre a receita bruta"
              acoes={<BotaoExportar onClick={exportarDre} />}
            >
              {/* Celular: escolha da coluna */}
              <div className="flex gap-1 border-b border-sand-100 bg-sand-50/60 p-2 md:hidden" role="group" aria-label="Visão da DRE">
                {(
                  [
                    ['geral', 'Geral'],
                    ['encontristas', 'Encontristas'],
                    ['servos', 'Servos'],
                  ] as const
                ).map(([id, r]) => (
                  <button
                    key={id}
                    onClick={() => setVisaoDre(id)}
                    aria-pressed={visaoDre === id}
                    className={`flex-1 rounded-md py-2 text-sm font-medium transition ${visaoDre === id ? 'bg-white text-brand-800 shadow-warm' : 'text-stone-500'}`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Demonstração do resultado comparativa</caption>
                  <thead className="bg-sand-100">
                    <tr>
                      <th scope="col" className={th}>Conta</th>
                      {(
                        [
                          ['geral', 'Geral'],
                          ['encontristas', 'Encontristas'],
                          ['servos', 'Servos'],
                        ] as const
                      ).map(([id, r]) => (
                        <th key={id} scope="col" colSpan={2} className={`${thR} ${visaoDre === id ? '' : 'hidden md:table-cell'}`}>
                          {r}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        { conta: 'Receita bruta de vendas', k: 'receita' as const, sinal: 1, estilo: 'font-medium text-stone-900' },
                        { conta: '(−) Custo das mercadorias vendidas', k: 'cmv' as const, sinal: -1, estilo: 'text-rose-600' },
                        { conta: '(=) Lucro bruto', k: 'lucro' as const, sinal: 1, estilo: 'font-bold text-emerald-700', total: true },
                      ]
                    ).map((linha) => (
                      <tr key={linha.conta} className={linha.total ? 'bg-sand-100' : 'border-b border-sand-100'}>
                        <th scope="row" className={`${tdBase} text-left ${linha.total ? 'font-semibold text-stone-900' : 'font-normal text-stone-700'} ${linha.k === 'cmv' ? 'pl-8' : ''}`}>
                          <button
                            onClick={() => setDetalhe({ conta: linha.k, tipo: filtros.tipo, periodoId: filtros.periodoId })}
                            className="text-left underline decoration-dotted decoration-stone-300 underline-offset-4 hover:text-brand-800 hover:decoration-brand-500"
                          >
                            {linha.conta}
                          </button>
                        </th>
                        {(['geral', 'encontristas', 'servos'] as const).map((col) => {
                          const d = dre[col]
                          const valor = d[linha.k] * linha.sinal
                          const av = d.receita > 0 ? (d[linha.k] / d.receita) * 100 * linha.sinal : 0
                          const oculto = visaoDre === col ? '' : 'hidden md:table-cell'
                          return [
                            <td key={`${col}-v`} className={`${tdBase} p-0 text-right tabular-nums ${linha.estilo} ${linha.total ? 'text-base' : ''} ${oculto}`}>
                              <button
                                onClick={() =>
                                  setDetalhe({
                                    conta: linha.k,
                                    tipo: col === 'encontristas' ? 'encontrista' : col === 'servos' ? 'encontreiro' : filtros.tipo,
                                    periodoId: filtros.periodoId,
                                  })
                                }
                                title="Clique para ver o detalhe"
                                className="-my-1 rounded-md px-1.5 py-1 underline decoration-dotted decoration-stone-300 underline-offset-4 transition hover:bg-brand-50 hover:decoration-brand-500"
                              >
                                {currency.format(valor)}
                              </button>
                            </td>,
                            <td key={`${col}-p`} className={`w-16 py-3 pr-4 text-right text-xs text-stone-400 tabular-nums ${oculto}`}>
                              {d.receita > 0 ? pct(av) : '—'}
                            </td>,
                          ]
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Resultados>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
              <div className="lg:col-span-3">
                <Resultados titulo="Resultado por período" subtitulo="Vendas para servos não têm período e aparecem na linha “Servos”">
                  {dre.porPeriodo.length === 0 ? (
                    <Vazio />
                  ) : (
                    <table className="w-full text-sm">
                      <caption className="sr-only">Receita, CMV e lucro por período</caption>
                      <thead className="bg-sand-100">
                        <tr>
                          <th scope="col" className={th}>Período</th>
                          <th scope="col" className={thR}>Receita</th>
                          <th scope="col" className={`${thR} hidden sm:table-cell`}>CMV</th>
                          <th scope="col" className={thR}>Lucro</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sand-100">
                        {dre.porPeriodo.map((p) => (
                          <tr
                            key={p.nome}
                            onClick={() => setDetalhe({ conta: 'receita', tipo: p.id === 'servos' ? 'encontreiro' : filtros.tipo, periodoId: p.id })}
                            className="cursor-pointer transition hover:bg-brand-50/50"
                            title="Clique para ver o detalhe"
                          >
                            <th scope="row" className={`${tdBase} text-left font-medium text-stone-900`}>
                              <span className="inline-flex items-center gap-1.5">
                                {p.nome}
                                <MousePointerClick className="h-3.5 w-3.5 text-stone-300" />
                              </span>
                            </th>
                            <td className={`${tdBase} text-right text-stone-800 tabular-nums`}>{currency.format(p.receita)}</td>
                            <td className={`${tdBase} hidden text-right text-stone-600 tabular-nums sm:table-cell`}>{currency.format(p.cmv)}</td>
                            <td className={`${tdBase} text-right font-semibold text-emerald-700 tabular-nums`}>{currency.format(p.receita - p.cmv)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Resultados>
              </div>
              <div className="lg:col-span-2">
                <Grafico titulo="Lucro bruto por período" contexto={[['Tipo', contexto[1][1]]]}>
                  <Barras cor="bg-[#c2652a]" itens={dre.porPeriodo.map((p) => ({ rotulo: p.nome, valor: p.receita - p.cmv }))} />
                </Grafico>
              </div>
            </div>
          </>
        )}
      </div>

      <EditarVendaSheet venda={editar} onFechar={() => setEditar(null)} />

      <DetalheDre pedido={detalhe} base={baseDetalhe} filtrosPagina={filtros} onFechar={() => setDetalhe(null)} />

      <ConfirmDialog
        open={!!apagar}
        title="Excluir venda?"
        description={
          apagar
            ? `${apagar.quantidade}× ${apagar.produtos?.nome ?? 'produto'} para ${comprador(apagar)} (${currency.format(
                apagar.quantidade * apagar.valor_unitario,
              )}) será removida. O estoque volta automaticamente.`
            : ''
        }
        confirmLabel="Excluir venda"
        onConfirm={confirmarApagar}
        onCancel={() => setApagar(null)}
      />
    </div>
  )
}
