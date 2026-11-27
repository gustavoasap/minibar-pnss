import { useMemo, useState } from 'react'
import { FileSpreadsheet, FileText, ClipboardList } from 'lucide-react'
import { useData } from '../context/DataProvider'
import { exportarExcel, exportarPdf } from '../lib/exportar'
import { ehEquipePais } from '../lib/pais'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const campo =
  'h-10 w-full rounded-lg border border-sand-200 bg-white px-2.5 text-sm text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)]'

type Situacao = '' | 'aberto' | 'zerada'

// Relatório geral de todas as comandas (quem comprou ou pagou algo):
// compras, pagamentos e saldo, com exportação em Excel e PDF.
export function RelatorioComandas() {
  const { vendas, pagamentos, participantes, encontreiros } = useData()
  const [tipo, setTipo] = useState<'' | 'encontrista' | 'encontreiro'>('')
  const [situacao, setSituacao] = useState<Situacao>('')

  const linhas = useMemo(() => {
    const mapa = new Map<string, { tipo: 'encontrista' | 'encontreiro'; id: string; compras: number; pago: number }>()
    const pegar = (t: 'encontrista' | 'encontreiro', id: string) => {
      const k = `${t}:${id}`
      let x = mapa.get(k)
      if (!x) {
        x = { tipo: t, id, compras: 0, pago: 0 }
        mapa.set(k, x)
      }
      return x
    }
    for (const v of vendas) {
      const id = v.comprador_tipo === 'encontrista' ? v.encontrista_id : v.encontreiro_id
      if (id) pegar(v.comprador_tipo, id).compras += v.quantidade * v.valor_unitario
    }
    for (const p of pagamentos) {
      const id = p.comprador_tipo === 'encontrista' ? p.encontrista_id : p.encontreiro_id
      if (id) pegar(p.comprador_tipo, id).pago += p.valor
    }
    return [...mapa.values()]
      .map((x) => {
        const p = x.tipo === 'encontrista' ? participantes.find((q) => q.id === x.id) : undefined
        const e = x.tipo === 'encontreiro' ? encontreiros.find((q) => q.id === x.id) : undefined
        const saldo = Math.round((x.compras - x.pago) * 100) / 100
        const grupo = x.tipo === 'encontrista' ? p?.circulos?.nome ?? 'Sem círculo' : e?.equipes?.nome ?? 'Sem equipe'
        return {
          ...x,
          nome: p?.nome_completo ?? e?.nome_completo ?? '—',
          tipoNome: x.tipo === 'encontrista' ? 'Encontrista' : ehEquipePais(e?.equipes?.nome) ? 'Pais' : 'Servo',
          grupo,
          saldo,
          situacao: saldo > 0 ? 'Em aberto' : saldo < 0 ? 'Crédito' : 'Zerada',
        }
      })
      .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.grupo.localeCompare(b.grupo, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [vendas, pagamentos, participantes, encontreiros])

  const filtradas = linhas.filter((l) => {
    if (tipo && l.tipo !== tipo) return false
    if (situacao === 'aberto' && l.saldo <= 0) return false
    if (situacao === 'zerada' && l.saldo > 0) return false
    return true
  })
  const tot = filtradas.reduce((t, l) => ({ compras: t.compras + l.compras, pago: t.pago + l.pago, saldo: t.saldo + l.saldo }), { compras: 0, pago: 0, saldo: 0 })
  const abertas = filtradas.filter((l) => l.saldo > 0).length

  const descricao = [
    tipo === 'encontrista' ? 'Encontristas' : tipo === 'encontreiro' ? 'Servos' : 'Encontristas e servos',
    situacao === 'aberto' ? 'em aberto' : situacao === 'zerada' ? 'zeradas' : 'em aberto e zeradas',
  ].join(' · ')

  function baixarExcel() {
    exportarExcel(
      'relatorio-comandas.xlsx',
      'Comandas',
      filtradas.map((l) => ({
        Tipo: l.tipoNome,
        Nome: l.nome,
        'Círculo/Equipe': l.grupo,
        Compras: l.compras,
        Pago: l.pago,
        'Valor a pagar': l.saldo,
        Situação: l.situacao,
      })),
    )
  }
  function baixarPdf() {
    exportarPdf({
      titulo: 'Relatório geral das comandas',
      subtitulo: `${descricao} · ${filtradas.length} comanda(s), ${abertas} em aberto`,
      colunas: [
        { titulo: 'Tipo' },
        { titulo: 'Nome' },
        { titulo: 'Círculo/Equipe' },
        { titulo: 'Compras', direita: true },
        { titulo: 'Pago', direita: true },
        { titulo: 'A pagar', direita: true },
        { titulo: 'Situação' },
      ],
      linhas: filtradas.map((l) => [l.tipoNome, l.nome, l.grupo, currency.format(l.compras), currency.format(l.pago), currency.format(l.saldo), l.situacao]),
      totais: ['Total', '', '', currency.format(tot.compras), currency.format(tot.pago), currency.format(tot.saldo), ''],
    })
  }

  return (
    <section className="mb-5 rounded-[var(--radius-card)] border border-sand-200 bg-white p-3.5 shadow-warm-sm sm:p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-900">
        <ClipboardList className="h-4 w-4 text-stone-400" />
        Relatório geral das comandas
      </h3>
      <div className="grid gap-2.5 sm:grid-cols-[1fr_1fr_auto_auto]">
        <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={campo} aria-label="Tipo de comanda">
          <option value="">Encontristas e servos</option>
          <option value="encontrista">Só encontristas</option>
          <option value="encontreiro">Só servos</option>
        </select>
        <select value={situacao} onChange={(e) => setSituacao(e.target.value as Situacao)} className={campo} aria-label="Situação da comanda">
          <option value="">Em aberto e zeradas</option>
          <option value="aberto">Só em aberto</option>
          <option value="zerada">Só zeradas</option>
        </select>
        <button
          onClick={baixarExcel}
          disabled={filtradas.length === 0}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-sand-200 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-sand-50 disabled:opacity-40"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Excel
        </button>
        <button
          onClick={baixarPdf}
          disabled={filtradas.length === 0}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-sand-200 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-sand-50 disabled:opacity-40"
        >
          <FileText className="h-4 w-4 text-rose-600" /> PDF
        </button>
      </div>
      <p className="mt-2.5 text-xs text-stone-500">
        {filtradas.length} comanda(s) · {abertas} em aberto · a receber {currency.format(Math.max(0, tot.saldo))}
      </p>
    </section>
  )
}
