import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { useVendas } from '../hooks/useVendas'
import { useProdutos } from '../hooks/useProdutos'
import { usePeriodos } from '../hooks/usePeriodos'
import { useVendedores } from '../hooks/useVendedores'
import { useParticipantes } from '../hooks/useParticipantes'
import { useEncontreiros } from '../hooks/useEncontreiros'
import { parseNumeroBR } from '../lib/parseNumeroBR'
import type { CompradorTipo, Venda } from '../types'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const campo =
  'w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-[15px] text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)]'
const rotulo = 'mb-1 block text-xs font-medium uppercase tracking-wide text-stone-500'

// Edição de um lançamento de venda (somente administrador).
export function EditarVendaSheet({ venda, onFechar }: { venda: Venda | null; onFechar: () => void }) {
  const toast = useToast()
  const { update } = useVendas()
  const { data: produtos } = useProdutos()
  const { data: periodos } = usePeriodos()
  const { data: vendedores } = useVendedores()
  const { data: participantes } = useParticipantes()
  const { data: encontreiros } = useEncontreiros()

  const [produtoId, setProdutoId] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  const [valor, setValor] = useState('')
  const [tipo, setTipo] = useState<CompradorTipo>('encontrista')
  const [pessoaId, setPessoaId] = useState('')
  const [periodoId, setPeriodoId] = useState('')
  const [vendedorId, setVendedorId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!venda) return
    setProdutoId(venda.produto_id)
    setQuantidade(String(venda.quantidade))
    setValor(venda.valor_unitario.toFixed(2).replace('.', ','))
    setTipo(venda.comprador_tipo)
    setPessoaId((venda.comprador_tipo === 'encontrista' ? venda.encontrista_id : venda.encontreiro_id) ?? '')
    setPeriodoId(venda.periodo_id ?? '')
    setVendedorId(venda.vendedor_id ?? '')
  }, [venda])

  if (!venda) return null

  const qtd = Math.floor(Number(quantidade))
  const unit = Math.round(parseNumeroBR(valor) * 100) / 100

  function trocarProduto(id: string) {
    setProdutoId(id)
    const p = produtos.find((x) => x.id === id)
    if (p && id !== venda!.produto_id) setValor(Number(p.valor_venda).toFixed(2).replace('.', ','))
    if (id === venda!.produto_id) setValor(venda!.valor_unitario.toFixed(2).replace('.', ','))
  }

  async function salvar() {
    if (!produtoId) return toast.error('Selecione o produto.')
    if (!(qtd > 0)) return toast.error('Quantidade precisa ser maior que zero.')
    if (!(unit >= 0)) return toast.error('Informe o valor unitário.')
    if (!pessoaId) return toast.error(tipo === 'encontrista' ? 'Selecione o encontrista.' : 'Selecione o servo.')
    if (tipo === 'encontrista' && !periodoId) return toast.error('Selecione o período.')
    const produto = produtos.find((x) => x.id === produtoId)
    const mudouProduto = produtoId !== venda!.produto_id
    setSaving(true)
    const res = await update(venda!.id, {
      produto_id: produtoId,
      quantidade: qtd,
      valor_unitario: unit,
      ...(mudouProduto ? { custo_unitario: produto?.controla_estoque === false ? 0 : Number(produto?.valor_compra ?? 0) } : {}),
      comprador_tipo: tipo,
      encontrista_id: tipo === 'encontrista' ? pessoaId : null,
      encontreiro_id: tipo === 'encontreiro' ? pessoaId : null,
      periodo_id: tipo === 'encontrista' ? periodoId : null,
      vendedor_id: vendedorId || null,
    })
    setSaving(false)
    if (!res.ok) return toast.error(res.message || 'Não foi possível salvar.')
    toast.success('Venda atualizada.')
    onFechar()
  }

  const pessoas =
    tipo === 'encontrista'
      ? participantes.map((p) => ({ id: p.id, nome: `${p.nome_completo}${p.circulos?.nome ? ` · ${p.circulos.nome}` : ''}` }))
      : encontreiros.map((e) => ({ id: e.id, nome: `${e.nome_completo}${e.equipes?.nome ? ` · ${e.equipes.nome}` : ''}` }))

  return (
    <Sheet
      open
      title="Editar venda"
      onClose={onFechar}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-stone-500">Novo subtotal</p>
            <p className="text-xl font-semibold text-stone-900 tabular-nums">{currency.format(qtd > 0 && unit >= 0 ? qtd * unit : 0)}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={onFechar} className="rounded-xl border border-sand-200 bg-white px-4 py-2.5 text-sm font-medium text-stone-700">
              Cancelar
            </button>
            <button onClick={salvar} disabled={saving} className="rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="rounded-lg bg-sand-50 px-3 py-2 text-xs text-stone-600">
          Registrada em {new Date(venda.created_at).toLocaleString('pt-BR')} · antes: {venda.quantidade}× {venda.produtos?.nome ?? ''} ={' '}
          {currency.format(venda.quantidade * venda.valor_unitario)}
        </p>
        <label>
          <span className={rotulo}>Produto</span>
          <select value={produtoId} onChange={(e) => trocarProduto(e.target.value)} className={campo}>
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className={rotulo}>Quantidade</span>
            <input type="number" min={1} inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} className={campo} />
          </label>
          <label>
            <span className={rotulo}>Valor unitário (R$)</span>
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} className={campo} />
          </label>
        </div>
        <div className="grid grid-cols-2 rounded-xl bg-sand-100 p-1">
          {(['encontrista', 'encontreiro'] as CompradorTipo[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                if (t !== tipo) {
                  setTipo(t)
                  setPessoaId('')
                }
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${tipo === t ? 'bg-white text-brand-800 shadow-warm' : 'text-stone-500'}`}
            >
              {t === 'encontrista' ? 'Encontrista' : 'Servo'}
            </button>
          ))}
        </div>
        <label>
          <span className={rotulo}>{tipo === 'encontrista' ? 'Encontrista' : 'Servo'}</span>
          <select value={pessoaId} onChange={(e) => setPessoaId(e.target.value)} className={campo}>
            <option value="">Selecione</option>
            {pessoas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        {tipo === 'encontrista' && (
          <label>
            <span className={rotulo}>Período</span>
            <select value={periodoId} onChange={(e) => setPeriodoId(e.target.value)} className={campo}>
              <option value="">Selecione</option>
              {periodos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span className={rotulo}>Vendedor</span>
          <select value={vendedorId} onChange={(e) => setVendedorId(e.target.value)} className={campo}>
            <option value="">Não informado</option>
            {vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nome}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Sheet>
  )
}
