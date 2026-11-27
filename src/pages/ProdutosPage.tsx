import { useMemo, useState } from 'react'
import { contemBusca } from '../lib/textMatch'
import { Package, Plus, Pencil, Trash2, Search, Boxes, Wallet, TrendingUp, FileSpreadsheet, Lock, LockOpen, Star } from 'lucide-react'
import { useProdutos, type ProdutoInput } from '../hooks/useProdutos'
import { useFornecedores } from '../hooks/useFornecedores'
import { usePermissoes } from '../hooks/usePermissoes'
import { Sheet } from '../components/Sheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FornecedorSelect } from '../components/FornecedorSelect'
import { ComboFornecedor } from '../components/ComboFornecedor'
import { ImportProdutosSheet } from '../components/ImportProdutosSheet'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { useToast } from '../components/Toast'
import type { Produto } from '../types'
import { precoAtual, reajustePendente, semControleEstoque } from '../lib/produto'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const emptyForm: ProdutoInput = {
  fornecedor_id: '',
  controla_estoque: true,
  nome: '',
  estoque_inicial: 0,
  valor_compra: 0,
  valor_venda: 0,
}

export function ProdutosPage() {
  const { data: produtos, loading, create, update, remove, createMany, definirBloqueio, definirFavorito } = useProdutos()
  const { data: fornecedores, create: createFornecedor } = useFornecedores()
  const { podeCadastrarProduto, isAdmin } = usePermissoes()
  const [bloqueando, setBloqueando] = useState<string | null>(null)
  async function alternarBloqueio(p: Produto) {
    setBloqueando(p.id)
    const res = await definirBloqueio(p.id, !p.bloqueado)
    setBloqueando(null)
    if (res.ok) toast.success(p.bloqueado ? `"${p.nome}" desbloqueado para venda.` : `"${p.nome}" bloqueado para venda.`)
    else toast.error(/column|bloqueado/i.test(res.message ?? '') && !/Somente/.test(res.message ?? '') ? 'Rode antes o script bloqueio-de-produto.sql no Supabase.' : res.message || 'Não foi possível alterar o bloqueio.')
  }
  const botaoBloqueio = (p: Produto, tamanho: string) =>
    isAdmin ? (
      <button
        onClick={() => alternarBloqueio(p)}
        disabled={bloqueando === p.id}
        title={p.bloqueado ? 'Desbloquear venda' : 'Bloquear venda'}
        aria-label={p.bloqueado ? `Desbloquear venda de ${p.nome}` : `Bloquear venda de ${p.nome}`}
        className={`flex ${tamanho} items-center justify-center rounded-lg transition disabled:opacity-40 ${
          p.bloqueado ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' : 'text-stone-400 hover:bg-sand-100 hover:text-stone-700'
        }`}
      >
        {p.bloqueado ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
      </button>
    ) : null
  async function alternarFavorito(p: Produto) {
    const res = await definirFavorito(p.id, !p.favorito)
    if (res.ok) toast.success(p.favorito ? `"${p.nome}" saiu dos favoritos.` : `"${p.nome}" agora aparece no topo da venda.`)
    else toast.error(/column|favorito/i.test(res.message ?? '') ? 'Rode antes o script produtos-favoritos.sql no Supabase.' : res.message || 'Não foi possível alterar.')
  }
  const botaoFavorito = (p: Produto, tamanho: string) =>
    podeCadastrarProduto ? (
      <button
        onClick={() => alternarFavorito(p)}
        title={p.favorito ? 'Tirar dos favoritos' : 'Favoritar (fica no topo da venda)'}
        aria-label={p.favorito ? `Tirar ${p.nome} dos favoritos` : `Favoritar ${p.nome}`}
        className={`flex ${tamanho} items-center justify-center rounded-lg transition ${p.favorito ? 'text-amber-500 hover:bg-amber-50' : 'text-stone-300 hover:bg-sand-100 hover:text-amber-500'}`}
      >
        <Star className="h-4 w-4" fill={p.favorito ? 'currentColor' : 'none'} />
      </button>
    ) : null
  const seloBloqueado = (p: Produto) =>
    p.bloqueado ? (
      <span className="ml-1.5 inline-flex items-center gap-1 rounded-md bg-rose-50 px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase text-rose-700 ring-1 ring-rose-200">
        <Lock className="h-3 w-3" /> Bloqueado
      </span>
    ) : null
  const toast = useToast()

  const [sheetOpen, setSheetOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<Produto | null>(null)
  const [form, setForm] = useState<ProdutoInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [toDelete, setToDelete] = useState<Produto | null>(null)
  // Separação: produtos com fornecedor (controlam estoque) x sem fornecedor.
  const [grupo, setGrupo] = useState<'com' | 'sem'>('com')
  const [filtroFornecedor, setFiltroFornecedor] = useState('')
  // Reajuste programado (opcional) no formulário.
  const [reajusteValor, setReajusteValor] = useState('')
  const [reajusteEm, setReajusteEm] = useState('')

  const qtdCom = produtos.filter((p) => !semControleEstoque(p)).length
  const qtdSem = produtos.length - qtdCom

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR')
    const f = filtroFornecedor.trim().toLocaleLowerCase('pt-BR')
    const fornecedorExato = fornecedores.some((x) => x.nome.toLocaleLowerCase('pt-BR') === f)
    return produtos.filter((p) => {
      if ((grupo === 'sem') !== semControleEstoque(p)) return false
      if (q && !contemBusca(p.nome, q)) return false
      if (grupo === 'com' && f) {
        const nomeForn = (p.fornecedores?.nome ?? '').toLocaleLowerCase('pt-BR')
        // escolhido na lista = nome exato; digitado = "contém"
        if (fornecedorExato ? nomeForn !== f : !nomeForn.includes(f)) return false
      }
      return true
    })
  }, [produtos, search, grupo, filtroFornecedor, fornecedores])

  // Totais da tabela (acompanham os filtros). Produtos sem controle de
  // estoque não têm quantidade, então não entram nos totais de estoque.
  const totais = useMemo(() => {
    let estoque = 0
    let compra = 0
    let venda = 0
    for (const p of filtered) {
      if (semControleEstoque(p)) continue
      estoque += p.estoque_inicial
      compra += p.estoque_inicial * p.valor_compra
      venda += p.estoque_inicial * precoAtual(p)
    }
    return { estoque, compra, venda }
  }, [filtered])

  const stats = useMemo(() => {
    const comEstoque = produtos.filter((p) => !semControleEstoque(p))
    const totalItens = comEstoque.reduce((sum, p) => sum + p.estoque_inicial, 0)
    const valorPotencial = comEstoque.reduce((sum, p) => sum + p.estoque_inicial * p.valor_venda, 0)
    const margemPotencial = comEstoque.reduce(
      (sum, p) => sum + p.estoque_inicial * (p.valor_venda - p.valor_compra),
      0,
    )
    return { totalItens, valorPotencial, margemPotencial }
  }, [produtos])

  function openNew() {
    setEditing(null)
    setForm({ ...emptyForm, controla_estoque: grupo === 'com' })
    setReajusteValor('')
    setReajusteEm('')
    setSheetOpen(true)
  }

  function openEdit(p: Produto) {
    setEditing(p)
    setForm({
      fornecedor_id: p.fornecedor_id ?? '',
      controla_estoque: !semControleEstoque(p),
      nome: p.nome,
      estoque_inicial: p.estoque_inicial,
      valor_compra: p.valor_compra,
      valor_venda: p.valor_venda,
    })
    setReajusteValor(p.reajuste_valor != null ? String(p.reajuste_valor) : '')
    setReajusteEm(isoParaLocal(p.reajuste_em))
    setSheetOpen(true)
  }

  async function handleSubmit() {
    if (!form.nome.trim()) {
      toast.error('Preencha o nome do produto.')
      return
    }
    if (form.controla_estoque && !form.fornecedor_id) {
      toast.error('Selecione o fornecedor (ou desmarque "Controlar estoque").')
      return
    }
    if (!(form.valor_venda > 0)) {
      toast.error('Informe o valor de venda.')
      return
    }
    // Sem controle de estoque: só nome e valor de venda; o resto vai zerado.
    const dados: ProdutoInput = form.controla_estoque
      ? { ...form }
      : { ...form, fornecedor_id: null, estoque_inicial: 0, valor_compra: 0 }
    // Reajuste programado: só envia quando usado (ou para apagar um existente).
    const temReajuste = reajusteValor.trim() !== '' || reajusteEm !== ''
    if (temReajuste) {
      const novo = Number(reajusteValor.replace(',', '.'))
      if (!(novo > 0) || !reajusteEm) {
        toast.error('Para reajustar, informe o novo preço e a data/hora a partir de quando vale.')
        return
      }
      dados.reajuste_valor = Math.round(novo * 100) / 100
      dados.reajuste_em = new Date(reajusteEm).toISOString()
    } else if (editing?.reajuste_em || editing?.reajuste_valor != null) {
      dados.reajuste_valor = null
      dados.reajuste_em = null
    }
    setSaving(true)
    const ok = editing ? await update(editing.id, dados) : await create(dados)
    setSaving(false)
    if (ok) {
      toast.success(editing ? 'Produto atualizado.' : 'Produto cadastrado.')
      setSheetOpen(false)
    } else {
      toast.error('Não foi possível salvar. Tente novamente.')
    }
  }

  async function handleDelete() {
    if (!toDelete) return
    await remove(toDelete.id)
    toast.success('Produto excluído.')
    setToDelete(null)
  }

  return (
    <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <PageHeader
        icon={Package}
        title="Produtos"
        subtitle="Mercadorias em consignação para o retiro"
        actions={
          podeCadastrarProduto && (
            <>
              <button
                onClick={() => setImportOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-700 shadow-warm-sm transition hover:shadow-warm"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span className="hidden sm:inline">Importar</span>
              </button>
              <button
                onClick={openNew}
                className="flex items-center gap-1.5 rounded-xl bg-brand-700 hover:bg-brand-800 px-3.5 py-2.5 text-sm font-medium text-white shadow-warm-sm transition hover:shadow-warm"
              >
                <Plus className="h-4 w-4" />
                Novo
              </button>
            </>
          )
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <div className="col-span-2 sm:col-span-1"><StatCard icon={Boxes} label="Itens em estoque" value={stats.totalItens.toString()} tone="brand" /></div>
        <StatCard icon={Wallet} label="Valor potencial" value={currency.format(stats.valorPotencial)} tone="gold" />
        <StatCard icon={TrendingUp} label="Margem potencial" value={currency.format(stats.margemPotencial)} tone="emerald" />
      </div>

      <div className="mb-3 grid grid-cols-2 rounded-xl border border-sand-200 bg-sand-100 p-1">
        {(
          [
            ['com', 'Produtos com fornecedor', qtdCom],
            ['sem', 'Produtos sem fornecedor', qtdSem],
          ] as const
        ).map(([id, rotulo, n]) => (
          <button
            key={id}
            onClick={() => setGrupo(id)}
            aria-pressed={grupo === id}
            className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-sm font-semibold transition ${
              grupo === id ? 'bg-white text-brand-800 shadow-warm' : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <span className="truncate">{rotulo}</span>
            <span className={`rounded-full px-1.5 text-xs ${grupo === id ? 'bg-brand-50 text-brand-700' : 'bg-white/70 text-stone-500'}`}>{n}</span>
          </button>
        ))}
      </div>


      <div className="mb-4 grid gap-2 md:grid-cols-1">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar produto..."
          className="w-full rounded-xl border border-sand-200 bg-white py-2.5 pl-9 pr-3 text-sm shadow-warm-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
      </div>
      {grupo === 'com' && (
        <ComboFornecedor
          value={filtroFornecedor}
          onChange={setFiltroFornecedor}
          opcoes={fornecedores.map((f) => f.nome)}
          placeholder="Fornecedor: digite ou selecione"
          className="md:hidden"
        />
      )}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-stone-400">Carregando...</p>
      ) : filtered.length === 0 ? (
        <EmptyState text={produtos.length === 0 ? 'Nenhum produto cadastrado ainda.' : 'Nada encontrado.'} />
      ) : (
        <>
          {/* Celular: lista compacta */}
          <ul className="divide-y divide-sand-100 overflow-hidden rounded-[var(--radius-card)] border border-sand-200 bg-white shadow-warm-sm md:hidden">
            {filtered.map((p) => {
              const livre = semControleEstoque(p)
              return (
                <li key={p.id} className="flex items-center gap-3 py-3 pl-4 pr-2">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium leading-snug text-stone-900">{p.nome}{seloBloqueado(p)}</p>
                    <p className="mt-0.5 truncate text-xs text-stone-500">
                      {livre ? (
                        <span className="font-medium text-emerald-700">Sem controle de estoque</span>
                      ) : (
                        <>
                          {p.estoque_inicial} un. · custo {currency.format(p.valor_compra)}
                          {p.fornecedores?.nome ? ` · ${p.fornecedores.nome}` : ''}
                        </>
                      )}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-sm font-semibold text-stone-900 tabular-nums">
                    {currency.format(precoAtual(p))}
                    {reajustePendente(p) && (
                      <span className="block text-[11px] font-normal text-amber-700">→ {currency.format(Number(p.reajuste_valor))}</span>
                    )}
                  </span>
                  {botaoFavorito(p, 'h-10 w-10 shrink-0')}
                  {botaoBloqueio(p, 'h-10 w-10 shrink-0')}
                  {podeCadastrarProduto && (
                    <div className="flex shrink-0">
                      <button
                        onClick={() => openEdit(p)}
                        aria-label={`Editar ${p.nome}`}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:bg-sand-100 hover:text-stone-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setToDelete(p)}
                        aria-label={`Excluir ${p.nome}`}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <dl className="mt-2.5 grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-card)] border border-sand-200 bg-sand-200 md:hidden">
            {(
              [
                ['Estoque inicial', totais.estoque.toLocaleString('pt-BR')],
                ['Total compra', currency.format(totais.compra)],
                ['Total venda', currency.format(totais.venda)],
              ] as const
            ).map(([rotulo, valor]) => (
              <div key={rotulo} className="bg-sand-100 px-2.5 py-2.5">
                <dt className="text-[10px] font-medium uppercase tracking-wider text-stone-500">{rotulo}</dt>
                <dd className="mt-0.5 truncate text-sm font-semibold text-stone-900 tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>

          {/* Desktop: table */}
          <div className="hidden w-full overflow-x-auto rounded-2xl border border-sand-200 bg-white shadow-warm-sm md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-sand-100 bg-sand-50/80 text-left text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <th className="px-4 py-2 normal-case tracking-normal">
                    {grupo === 'com' ? (
                      <ComboFornecedor
                        value={filtroFornecedor}
                        onChange={setFiltroFornecedor}
                        opcoes={fornecedores.map((f) => f.nome)}
                        placeholder="Fornecedor"
                        className="min-w-44"
                      />
                    ) : (
                      <span className="text-xs font-semibold uppercase tracking-wide">Fornecedor</span>
                    )}
                  </th>
                  <th className="px-4 py-3">Produto</th>
                  <th className="px-4 py-3 text-right">Estoque inicial</th>
                  <th className="px-4 py-3 text-right">Valor unit. compra</th>
                  <th className="px-4 py-3 text-right">Valor unit. venda</th>
                  <th className="px-4 py-3 text-right">Valor total compra</th>
                  <th className="px-4 py-3 text-right">Valor total venda</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-sand-50 last:border-0 transition hover:bg-sand-50/60">
                    <td className="px-4 py-3 text-stone-600">{p.fornecedores?.nome ?? '—'}</td>
                    <td className="px-4 py-3 font-medium text-stone-900">{p.nome}{seloBloqueado(p)}</td>
                    <td className="px-4 py-3 text-right text-stone-600">
                      {semControleEstoque(p) ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">livre</span>
                      ) : (
                        p.estoque_inicial
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-stone-600">
                      {semControleEstoque(p) ? '—' : currency.format(p.valor_compra)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-medium text-emerald-700">{currency.format(precoAtual(p))}</span>
                      {reajustePendente(p) && (
                        <span className="block text-[11px] text-amber-700">
                          → {currency.format(Number(p.reajuste_valor))} em {dataHoraCurta(p.reajuste_em!)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-stone-700 tabular-nums">
                      {semControleEstoque(p) ? '—' : currency.format(p.estoque_inicial * p.valor_compra)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-stone-900 tabular-nums">
                      {semControleEstoque(p) ? '—' : currency.format(p.estoque_inicial * precoAtual(p))}
                    </td>
                    <td className="w-36 whitespace-nowrap px-4 py-3">
                      <div className="flex justify-end gap-1">
                      {botaoFavorito(p, 'h-8 w-8')}
                      {botaoBloqueio(p, 'h-8 w-8')}
                      {podeCadastrarProduto && (
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => openEdit(p)}
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-sand-100 hover:text-stone-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setToDelete(p)}
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-sand-200 bg-sand-100 font-semibold text-stone-900">
                  <td className="px-4 py-3 text-sm" colSpan={2}>
                    Totais <span className="font-normal text-stone-500">({filtered.length} produto{filtered.length === 1 ? '' : 's'})</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{totais.estoque.toLocaleString('pt-BR')}</td>
                  <td className="px-4 py-3" />
                  <td className="px-4 py-3" />
                  <td className="px-4 py-3 text-right tabular-nums">{currency.format(totais.compra)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-700">{currency.format(totais.venda)}</td>
                  <td className="px-4 py-3" />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}

      <Sheet
        open={sheetOpen}
        title={editing ? 'Editar produto' : 'Novo produto'}
        onClose={() => setSheetOpen(false)}
        footer={
          <div className="flex gap-2">
            <button
              onClick={() => setSheetOpen(false)}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-stone-600 hover:bg-sand-100"
            >
              Cancelar
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="flex-1 rounded-xl bg-brand-700 hover:bg-brand-800 px-4 py-2.5 text-sm font-medium text-white shadow-warm-sm transition hover:shadow-warm disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-sand-200 bg-sand-50/60 p-3">
            <input
              type="checkbox"
              checked={form.controla_estoque}
              onChange={(e) => setForm((f) => ({ ...f, controla_estoque: e.target.checked }))}
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
            />
            <span>
              <span className="block text-sm font-medium text-stone-900">Controlar estoque</span>
              <span className="block text-xs text-stone-500">
                {form.controla_estoque
                  ? 'Com fornecedor, quantidade e custo. A venda para quando acabar.'
                  : 'Sem fornecedor, sem quantidade e sem custo (ex: bebidas e alimentos do mercado). Vende sem limite, pelo valor cheio.'}
              </span>
            </span>
          </label>

          {form.controla_estoque && (
            <FornecedorSelect
              value={form.fornecedor_id ?? ''}
              onChange={(id) => setForm((f) => ({ ...f, fornecedor_id: id }))}
              options={fornecedores}
              onCreate={createFornecedor}
            />
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">Produto</label>
            <input
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              placeholder="Ex: Camiseta P"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          {form.controla_estoque && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">
              Estoque inicial (antes do retiro)
            </label>
            <input
              type="number"
              min={0}
              value={form.estoque_inicial}
              onChange={(e) => setForm((f) => ({ ...f, estoque_inicial: Number(e.target.value) }))}
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          )}

          <div className={`grid gap-3 ${form.controla_estoque ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {form.controla_estoque && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700">
                Valor de compra (R$)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.valor_compra}
                onChange={(e) => setForm((f) => ({ ...f, valor_compra: Number(e.target.value) }))}
                className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
            )}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700">
                Valor de venda (R$)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.valor_venda}
                onChange={(e) => setForm((f) => ({ ...f, valor_venda: Number(e.target.value) }))}
                className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </div>
          <p className="-mt-2 text-xs text-stone-500">
            Mudar o valor de venda vale para as próximas vendas. As vendas já registradas mantêm o preço da época.
          </p>

          <div className="rounded-xl border border-sand-200 bg-sand-50/60 p-3">
            <p className="text-sm font-medium text-stone-900">Reajuste programado (opcional)</p>
            <p className="mb-2.5 text-xs text-stone-500">
              Ex.: R$ 12 agora e R$ 15 a partir de sábado 18h. O app passa a cobrar o novo preço sozinho no horário.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">Novo preço (R$)</label>
                <input
                  inputMode="decimal"
                  value={reajusteValor}
                  onChange={(e) => setReajusteValor(e.target.value)}
                  placeholder="Ex: 15,00"
                  className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">A partir de</label>
                <input
                  type="datetime-local"
                  value={reajusteEm}
                  onChange={(e) => setReajusteEm(e.target.value)}
                  className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </div>
            {(reajusteValor || reajusteEm) && (
              <button
                type="button"
                onClick={() => {
                  setReajusteValor('')
                  setReajusteEm('')
                }}
                className="mt-2 text-xs font-medium text-rose-600 hover:underline"
              >
                Remover reajuste programado
              </button>
            )}
          </div>
        </div>
      </Sheet>

      <ImportProdutosSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        fornecedores={fornecedores}
        onCreateFornecedor={createFornecedor}
        onImport={createMany}
      />

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir produto?"
        description={`"${toDelete?.nome}" será removido do cadastro. Essa ação não pode ser desfeita.`}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}


function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-white/50 py-14 text-center">
      <Package className="mb-2 h-8 w-8 text-stone-300" />
      <p className="text-sm text-stone-400">{text}</p>
    </div>
  )
}

function isoParaLocal(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function dataHoraCurta(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}
