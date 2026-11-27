import { useMemo, useState } from 'react'
import { ChevronDown, FileSpreadsheet, FileText, UserCheck } from 'lucide-react'
import type { Venda } from '../types'
import { exportarExcel, exportarPdf } from '../lib/exportar'
import { ehEquipePais } from '../lib/pais'
import { dataDaVenda, periodoCurto } from '../lib/retiro'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const inteiro = new Intl.NumberFormat('pt-BR')
const campo =
  'h-10 w-full rounded-lg border border-sand-200 bg-white px-2.5 text-sm text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)]'

const comprador = (v: Venda) => (v.comprador_tipo === 'encontrista' ? v.participantes?.nome_completo : v.encontreiros?.nome_completo) ?? '—'
const tipoDe = (v: Venda) => (v.comprador_tipo === 'encontrista' ? 'Encontrista' : ehEquipePais(v.encontreiros?.equipes?.nome) ? 'Pais' : 'Servo')
const grupoDe = (v: Venda) => (v.comprador_tipo === 'encontrista' ? v.participantes?.circulos?.nome : v.encontreiros?.equipes?.nome) ?? ''

type Grupo = {
  id: string
  nome: string
  vendas: Venda[]
  total: number
  itens: number
  compradores: number
  produtos: { nome: string; qtd: number; total: number }[]
}

// Relatório por vendedor: o que cada um vendeu, para quem, quantidades e valores.
// Usa as vendas já filtradas pela barra de filtros da Central de Relatórios.
export function RelatorioVendedores({ vendas }: { vendas: Venda[] }) {
  const [vendedorId, setVendedorId] = useState('')
  const [abertos, setAbertos] = useState<Set<string>>(new Set())

  const grupos = useMemo<Grupo[]>(() => {
    const mapa = new Map<string, Venda[]>()
    for (const v of vendas) {
      const k = v.vendedor_id ?? 'sem'
      const l = mapa.get(k)
      if (l) l.push(v)
      else mapa.set(k, [v])
    }
    return [...mapa.entries()]
      .map(([id, lista]) => {
        const ord = [...lista].sort((a, b) => a.created_at.localeCompare(b.created_at))
        const prod = new Map<string, { nome: string; qtd: number; total: number }>()
        for (const v of ord) {
          const nome = v.produtos?.nome ?? 'Produto removido'
          const p = prod.get(nome) ?? { nome, qtd: 0, total: 0 }
          p.qtd += v.quantidade
          p.total += v.quantidade * v.valor_unitario
          prod.set(nome, p)
        }
        return {
          id,
          nome: ord[0]?.vendedores?.nome ?? 'Sem vendedor',
          vendas: ord,
          total: ord.reduce((s, v) => s + v.quantidade * v.valor_unitario, 0),
          itens: ord.reduce((s, v) => s + v.quantidade, 0),
          compradores: new Set(ord.map((v) => `${v.comprador_tipo}:${v.encontrista_id ?? v.encontreiro_id}`)).size,
          produtos: [...prod.values()].sort((a, b) => b.total - a.total),
        }
      })
      .sort((a, b) => b.total - a.total)
  }, [vendas])

  const visiveis = vendedorId ? grupos.filter((g) => g.id === vendedorId) : grupos
  const totalGeral = visiveis.reduce((s, g) => s + g.total, 0)
  const itensGeral = visiveis.reduce((s, g) => s + g.itens, 0)

  const alternar = (id: string) =>
    setAbertos((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  function baixarExcel() {
    const linhas: Record<string, unknown>[] = []
    for (const g of visiveis) {
      for (const v of g.vendas) {
        linhas.push({
          Vendedor: g.nome,
          Data: dataDaVenda(v),
          Período: periodoCurto(v.periodos?.nome),
          Comprador: comprador(v),
          Tipo: tipoDe(v),
          'Círculo/Equipe': grupoDe(v),
          Produto: v.produtos?.nome ?? '',
          Quantidade: v.quantidade,
          'Valor unitário': v.valor_unitario,
          'Valor total': v.quantidade * v.valor_unitario,
        })
      }
      linhas.push({ Vendedor: `TOTAL ${g.nome}`, Quantidade: g.itens, 'Valor total': g.total })
    }
    linhas.push({ Vendedor: 'TOTAL GERAL', Quantidade: itensGeral, 'Valor total': totalGeral })
    exportarExcel('relatorio-vendedores.xlsx', 'Vendedores', linhas)
  }

  function baixarPdf() {
    const linhas: string[][] = []
    for (const g of visiveis) {
      linhas.push([`▸ ${g.nome}`, '', '', '', '', '', ''])
      for (const v of g.vendas) {
        linhas.push([
          '',
          `${dataDaVenda(v)} ${periodoCurto(v.periodos?.nome)}`.trim(),
          `${comprador(v)} (${tipoDe(v)})`,
          v.produtos?.nome ?? '',
          inteiro.format(v.quantidade),
          currency.format(v.valor_unitario),
          currency.format(v.quantidade * v.valor_unitario),
        ])
      }
      linhas.push(['', '', '', `Total ${g.nome}`, inteiro.format(g.itens), '', currency.format(g.total)])
    }
    exportarPdf({
      titulo: 'Relatório de vendedores',
      subtitulo: `${visiveis.length} vendedor(es) · ${inteiro.format(itensGeral)} itens · ${currency.format(totalGeral)}`,
      colunas: [
        { titulo: 'Vendedor' },
        { titulo: 'Data' },
        { titulo: 'Comprador' },
        { titulo: 'Produto' },
        { titulo: 'Qtd', direita: true },
        { titulo: 'Unitário', direita: true },
        { titulo: 'Total', direita: true },
      ],
      linhas,
      totais: ['Total geral', '', '', '', inteiro.format(itensGeral), '', currency.format(totalGeral)],
    })
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="grid gap-2.5 rounded-[var(--radius-card)] border border-sand-200 bg-white p-3.5 shadow-warm-sm sm:grid-cols-[1fr_auto_auto]">
        <select value={vendedorId} onChange={(e) => setVendedorId(e.target.value)} className={campo} aria-label="Vendedor">
          <option value="">Todos os vendedores</option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome}
            </option>
          ))}
        </select>
        <button
          onClick={baixarExcel}
          disabled={visiveis.length === 0}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-sand-200 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-sand-50 disabled:opacity-40"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Excel
        </button>
        <button
          onClick={baixarPdf}
          disabled={visiveis.length === 0}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-sand-200 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-sand-50 disabled:opacity-40"
        >
          <FileText className="h-4 w-4 text-rose-600" /> PDF
        </button>
        <p className="text-xs text-stone-500 sm:col-span-3">
          {visiveis.length} vendedor(es) · {inteiro.format(itensGeral)} itens · total {currency.format(totalGeral)} · respeita os filtros acima
        </p>
      </div>

      {visiveis.length === 0 && (
        <p className="rounded-[var(--radius-card)] border border-sand-200 bg-white p-6 text-center text-sm text-stone-500">Nenhuma venda nos filtros escolhidos.</p>
      )}

      {visiveis.map((g) => {
        const aberto = abertos.has(g.id) || visiveis.length === 1
        return (
          <article key={g.id} className="overflow-hidden rounded-[var(--radius-card)] border border-sand-200 bg-white shadow-warm-sm">
            <button onClick={() => alternar(g.id)} className="flex w-full items-center gap-3 p-3.5 text-left hover:bg-sand-50" aria-expanded={aberto}>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <UserCheck className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-stone-900">{g.nome}</span>
                <span className="block text-xs text-stone-500">
                  {g.vendas.length} venda(s) · {inteiro.format(g.itens)} itens · {g.compradores} comprador(es)
                </span>
              </span>
              <span className="text-right font-semibold tabular-nums text-stone-900">{currency.format(g.total)}</span>
              <ChevronDown className={`h-4 w-4 text-stone-400 transition ${aberto ? 'rotate-180' : ''}`} />
            </button>

            {aberto && (
              <div className="border-t border-sand-100 p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Por produto</p>
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {g.produtos.map((p) => (
                    <span key={p.nome} className="rounded-full border border-sand-200 bg-sand-50 px-2.5 py-1 text-xs text-stone-700">
                      {p.nome}: <b>{inteiro.format(p.qtd)}</b> · {currency.format(p.total)}
                    </span>
                  ))}
                </div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Vendas detalhadas</p>
                <div className="hidden lg:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-sand-200 text-left text-xs text-stone-500">
                        <th className="py-1.5 pr-2">Data</th>
                        <th className="py-1.5 pr-2">Comprador</th>
                        <th className="py-1.5 pr-2">Produto</th>
                        <th className="py-1.5 pr-2 text-right">Qtd</th>
                        <th className="py-1.5 pr-2 text-right">Unitário</th>
                        <th className="py-1.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.vendas.map((v) => (
                        <tr key={v.id} className="border-b border-sand-100">
                          <td className="py-1.5 pr-2 whitespace-nowrap text-stone-600">
                            {dataDaVenda(v)} {periodoCurto(v.periodos?.nome)}
                          </td>
                          <td className="py-1.5 pr-2 text-stone-800">
                            {comprador(v)} <span className="text-xs text-stone-500">· {tipoDe(v)}{grupoDe(v) ? ` · ${grupoDe(v)}` : ''}</span>
                          </td>
                          <td className="py-1.5 pr-2 text-stone-800">{v.produtos?.nome ?? 'Produto removido'}</td>
                          <td className="py-1.5 pr-2 text-right tabular-nums">{inteiro.format(v.quantidade)}</td>
                          <td className="py-1.5 pr-2 text-right tabular-nums text-stone-600">{currency.format(v.valor_unitario)}</td>
                          <td className="py-1.5 text-right font-medium tabular-nums">{currency.format(v.quantidade * v.valor_unitario)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="font-semibold">
                        <td className="pt-2" colSpan={3}>Total</td>
                        <td className="pt-2 text-right tabular-nums">{inteiro.format(g.itens)}</td>
                        <td />
                        <td className="pt-2 text-right tabular-nums">{currency.format(g.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <ul className="flex flex-col divide-y divide-sand-100 lg:hidden">
                  {g.vendas.map((v) => (
                    <li key={v.id} className="py-2 text-sm">
                      <div className="flex justify-between gap-2">
                        <span className="min-w-0 text-stone-800">
                          {inteiro.format(v.quantidade)}× {v.produtos?.nome ?? 'Produto removido'}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">{currency.format(v.quantidade * v.valor_unitario)}</span>
                      </div>
                      <p className="text-xs text-stone-500">
                        {comprador(v)} · {tipoDe(v)} · {dataDaVenda(v)} {periodoCurto(v.periodos?.nome)}
                      </p>
                    </li>
                  ))}
                  <li className="flex justify-between pt-2 text-sm font-semibold">
                    <span>Total ({inteiro.format(g.itens)} itens)</span>
                    <span className="tabular-nums">{currency.format(g.total)}</span>
                  </li>
                </ul>
              </div>
            )}
          </article>
        )
      })}
    </section>
  )
}
