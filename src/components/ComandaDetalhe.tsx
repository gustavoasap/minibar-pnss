import { useMemo, useState } from 'react'
import type * as XLSXType from 'xlsx'
import { Download, Plus, Receipt, Trash2, Wallet, Pencil } from 'lucide-react'
import { useVendas } from '../hooks/useVendas'
import { usePagamentos } from '../hooks/usePagamentos'
import { usePermissoes } from '../hooks/usePermissoes'
import { useVendedorAtual } from '../hooks/useVendedorAtual'
import { useSession } from '../hooks/useSession'
import { backendMode } from '../lib/supabase'
import { parseNumeroBR } from '../lib/parseNumeroBR'
import { useToast } from './Toast'
import { dataDaVenda, periodoCurto } from '../lib/retiro'
import { ConfirmDialog } from './ConfirmDialog'
import { EditarVendaSheet } from './EditarVendaSheet'
import { FORMAS_PAGAMENTO, type CompradorTipo, type FormaPagamento, type Pagamento } from '../types'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const nomeForma = (f: FormaPagamento) => FORMAS_PAGAMENTO.find((x) => x.id === f)?.label ?? f

interface Props {
  tipo: CompradorTipo
  pessoaId: string
  nome: string
}

// Comanda completa de um encontrista ou servo: compras, pagamentos e o
// residual a pagar (compras - pagamentos).
export function ComandaDetalhe({ tipo, pessoaId, nome }: Props) {
  const toast = useToast()
  const { session } = useSession()
  const vendedorAtual = useVendedorAtual(backendMode === 'real' ? session?.user.id ?? null : null)
  const { podeRegistrarVenda, isAdmin } = usePermissoes()

  const filtro = tipo === 'encontrista' ? { encontristaId: pessoaId } : { encontreiroId: pessoaId }
  const { data: vendas } = useVendas(filtro)
  const [editarVenda, setEditarVenda] = useState<string | null>(null)
  const [editandoPg, setEditandoPg] = useState<string | null>(null)
  const { data: pagamentos, create, remove, update: atualizarPagamento } = usePagamentos(filtro)

  const [novoAberto, setNovoAberto] = useState(false)
  const [valor, setValor] = useState('')
  const [forma, setForma] = useState<FormaPagamento | ''>('')
  const [saving, setSaving] = useState(false)
  const [apagar, setApagar] = useState<Pagamento | null>(null)

  // Uma linha por venda, em ordem cronológica: Data | Período | Produto | Qtd | Valor total.
  const compras = useMemo(
    () =>
      [...vendas]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((v) => ({
          id: v.id,
          data: dataDaVenda(v),
          periodo: periodoCurto(v.periodos?.nome) || '—',
          nome: v.produtos?.nome ?? 'Atualizando…',
          quantidade: v.quantidade,
          total: v.quantidade * v.valor_unitario,
        })),
    [vendas],
  )
  const { remove: removerVenda } = useVendas()
  const [apagarVenda, setApagarVenda] = useState<(typeof compras)[number] | null>(null)

  async function confirmarApagarVenda() {
    if (!apagarVenda) return
    const ok = await removerVenda(apagarVenda.id)
    setApagarVenda(null)
    if (ok) toast.success('Venda excluída.')
    else toast.error('Não foi possível excluir. Só o administrador pode excluir vendas.')
  }

  const totalCompras = compras.reduce((s, c) => s + c.total, 0)
  const totalPago = pagamentos.reduce((s, p) => s + p.valor, 0)
  const aPagar = Math.round((totalCompras - totalPago) * 100) / 100

  function abrirNovo() {
    setEditandoPg(null)
    setValor(aPagar > 0 ? aPagar.toFixed(2).replace('.', ',') : '')
    setForma('')
    setNovoAberto(true)
  }

  function abrirEdicaoPagamento(p: Pagamento) {
    setEditandoPg(p.id)
    setValor(p.valor.toFixed(2).replace('.', ','))
    setForma(p.forma)
    setNovoAberto(true)
  }

  async function salvarPagamento() {
    const v = Math.round(parseNumeroBR(valor) * 100) / 100
    if (!(v > 0)) {
      toast.error('Informe o valor pago.')
      return
    }
    if (!forma) {
      toast.error('Selecione a forma de pagamento.')
      return
    }
    setSaving(true)
    if (editandoPg) {
      const res = await atualizarPagamento(editandoPg, { valor: v, forma })
      setSaving(false)
      if (!res.ok) return toast.error(res.message || 'Não foi possível salvar.')
      toast.success('Pagamento corrigido.')
      setEditandoPg(null)
      setNovoAberto(false)
      return
    }
    const res = await create({
      comprador_tipo: tipo,
      encontrista_id: tipo === 'encontrista' ? pessoaId : null,
      encontreiro_id: tipo === 'encontreiro' ? pessoaId : null,
      valor: v,
      forma,
      vendedor_id: vendedorAtual?.id ?? null,
    })
    setSaving(false)
    if (!res.ok) {
      toast.error(res.message || 'Não foi possível lançar o pagamento.')
      return
    }
    toast.success('Pagamento lançado.')
    setNovoAberto(false)
  }

  async function confirmarApagar() {
    if (!apagar) return
    const ok = await remove(apagar.id)
    setApagar(null)
    if (ok) toast.success('Pagamento excluído.')
    else toast.error('Não foi possível excluir.')
  }

  async function exportar() {
    const XLSX: typeof XLSXType = await import('xlsx')
    const linhas: (string | number)[][] = [
      [`Comanda - ${nome}`],
      [],
      ['COMPRAS'],
      ['Data', 'Período', 'Produto', 'Quantidade', 'Valor total'],
      ...compras.map((c) => [c.data, c.periodo, c.nome, c.quantidade, c.total]),
      ['Total das compras', '', '', '', totalCompras],
      [],
      ['PAGAMENTOS'],
      ['Data', 'Forma de pagamento', 'Valor pago'],
      ...pagamentos.map((p) => [new Date(p.created_at).toLocaleString('pt-BR'), nomeForma(p.forma), -p.valor]),
      ['Total pago', '', -totalPago],
      [],
      ['VALOR A PAGAR', '', aPagar],
    ]
    const ws = XLSX.utils.aoa_to_sheet(linhas)
    ws['!cols'] = [{ wch: 32 }, { wch: 20 }, { wch: 14 }]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Comanda')
    XLSX.writeFile(wb, `comanda-${nome.replace(/\s+/g, '-').toLowerCase()}.xlsx`)
  }

  const th = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-500'

  return (
    <div className="flex flex-col gap-4">
      {/* Compras */}
      <section className="overflow-x-auto rounded-2xl border border-sand-200 bg-white shadow-warm-sm">
        <h3 className="flex items-center gap-1.5 border-b border-sand-100 bg-sand-50/80 px-3 py-2.5 text-sm font-semibold text-stone-900">
          <Receipt className="h-4 w-4 text-brand-500" /> Compras
        </h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sand-100">
              <th className={th}>Data</th>
              <th className={th}>Período</th>
              <th className={th}>Produto</th>
              <th className={`${th} text-right`}>Qtd</th>
              <th className={`${th} text-right`}>Valor total</th>
              {isAdmin && <th className="w-8" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-50">
            {compras.map((c) => (
              <tr key={c.id}>
                <td data-label="Data" className="whitespace-nowrap px-3 py-2 text-stone-600 tabular-nums">{c.data}</td>
                <td data-label="Período" className="whitespace-nowrap px-3 py-2 text-stone-600">{c.periodo}</td>
                <td data-label="Produto" className="px-3 py-2 font-medium text-stone-900">{c.nome}</td>
                <td data-label="Quantidade" className="px-3 py-2 text-right tabular-nums text-stone-600">{c.quantidade}</td>
                <td data-label="Valor total" className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-stone-700">{currency.format(c.total)}</td>
                {isAdmin && (
                  <td data-label="" className="whitespace-nowrap pr-2 text-right">
                    <button
                      onClick={() => setEditarVenda(c.id)}
                      title="Editar venda"
                      aria-label={`Editar venda de ${c.nome}`}
                      className="rounded-lg p-1 text-stone-300 hover:bg-sand-100 hover:text-stone-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setApagarVenda(c)}
                      title="Excluir venda"
                      aria-label={`Excluir venda de ${c.nome}`}
                      className="rounded-lg p-1 text-stone-300 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {compras.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="px-3 py-5 text-center text-stone-400">
                  Nenhuma compra registrada.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-sand-200 bg-sand-50/60">
              <td colSpan={4} className="px-3 py-2 text-right font-medium text-stone-600">
                Total das compras
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-stone-900">
                {currency.format(totalCompras)}
              </td>
              {isAdmin && <td />}
            </tr>
          </tfoot>
        </table>
      </section>

      {/* Pagamentos */}
      <section className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-warm-sm">
        <div className="flex items-center justify-between border-b border-sand-100 bg-sand-50/80 px-3 py-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
            <Wallet className="h-4 w-4 text-emerald-600" /> Pagamentos realizados
          </h3>
          {podeRegistrarVenda && !novoAberto && (
            <button
              onClick={abrirNovo}
              className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-warm-sm transition hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Lançar pagamento
            </button>
          )}
        </div>

        {novoAberto && (
          <div className="flex flex-col gap-2 border-b border-sand-100 bg-emerald-50/40 p-3">
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              inputMode="decimal"
              placeholder="Valor pago (ex: 25,00)"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            <div className="grid grid-cols-2 gap-1.5">
              {FORMAS_PAGAMENTO.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setForma(f.id)}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                    forma === f.id ? 'border-transparent bg-emerald-600 text-white' : 'border-sand-200 bg-white text-stone-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setNovoAberto(false)
                  setEditandoPg(null)
                }}
                className="flex-1 rounded-xl border border-sand-200 bg-white px-3 py-2 text-sm font-medium text-stone-600"
              >
                Cancelar
              </button>
              <button
                onClick={salvarPagamento}
                disabled={saving}
                className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Salvando...' : editandoPg ? 'Salvar correção' : 'Confirmar'}
              </button>
            </div>
          </div>
        )}

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sand-100">
              <th className={th}>Pagamento</th>
              <th className={th}>Forma</th>
              <th className={`${th} text-right`}>Valor pago</th>
              {isAdmin && <th className="w-8" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-50">
            {pagamentos.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap px-3 py-2 text-stone-600">{dataHora(p.created_at)}</td>
                <td className="px-3 py-2 text-stone-700">{nomeForma(p.forma)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums text-emerald-700">
                  − {currency.format(p.valor)}
                </td>
                {isAdmin && (
                  <td className="whitespace-nowrap pr-2 text-right">
                    <button
                      onClick={() => abrirEdicaoPagamento(p)}
                      title="Editar pagamento"
                      aria-label="Editar pagamento"
                      className="rounded-lg p-1 text-stone-300 hover:bg-sand-100 hover:text-stone-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setApagar(p)}
                      title="Excluir pagamento"
                      className="rounded-lg p-1 text-stone-300 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {pagamentos.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 4 : 3} className="px-3 py-5 text-center text-stone-400">
                  Nenhum pagamento lançado.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-sand-200 bg-sand-50/60">
              <td colSpan={2} className="px-3 py-2 text-right font-medium text-stone-600">
                Total pago
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
                − {currency.format(totalPago)}
              </td>
              {isAdmin && <td />}
            </tr>
          </tfoot>
        </table>
      </section>

      {/* Residual */}
      <div
        className={`flex items-center justify-between rounded-2xl px-4 py-4 shadow-warm ${
          aPagar > 0
            ? 'bg-brand-700 text-white'
            : 'bg-emerald-600 text-white'
        }`}
      >
        <span className="text-base font-semibold">{aPagar > 0 ? 'Valor a pagar' : aPagar < 0 ? 'Crédito (pagou a mais)' : 'Comanda quitada'}</span>
        <span className="text-2xl font-bold tabular-nums">{currency.format(Math.abs(aPagar))}</span>
      </div>

      <button
        onClick={exportar}
        className="flex items-center justify-center gap-1.5 self-end rounded-xl border border-sand-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-warm-sm"
      >
        <Download className="h-4 w-4" /> Exportar comanda
      </button>

      <EditarVendaSheet venda={vendas.find((v) => v.id === editarVenda) ?? null} onFechar={() => setEditarVenda(null)} />

      <ConfirmDialog
        open={!!apagarVenda}
        title="Excluir venda?"
        description={
          apagarVenda
            ? `${apagarVenda.quantidade}× ${apagarVenda.nome} (${currency.format(apagarVenda.total)}) será removida. O estoque volta automaticamente.`
            : ''
        }
        confirmLabel="Excluir venda"
        onConfirm={confirmarApagarVenda}
        onCancel={() => setApagarVenda(null)}
      />

      <ConfirmDialog
        open={!!apagar}
        title="Excluir pagamento?"
        description={apagar ? `${nomeForma(apagar.forma)} de ${currency.format(apagar.valor)} será removido da comanda.` : ''}
        confirmLabel="Excluir"
        onConfirm={confirmarApagar}
        onCancel={() => setApagar(null)}
      />
    </div>
  )
}
