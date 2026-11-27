import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ehEquipePais, ehPaisAvulso, NOME_PAIS_AVULSO } from '../lib/pais'
import { contemBusca } from '../lib/textMatch'
import { useFornecedores } from '../hooks/useFornecedores'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { usePeriodos } from '../hooks/usePeriodos'
import { useVendedores } from '../hooks/useVendedores'
import { useCirculos } from '../hooks/useCirculos'
import { useParticipantes } from '../hooks/useParticipantes'
import { useEquipes } from '../hooks/useEquipes'
import { useEncontreiros } from '../hooks/useEncontreiros'
import { useEstoque } from '../hooks/useEstoque'
import { useVendas, type VendaInput } from '../hooks/useVendas'
import { usePagamentos } from '../hooks/usePagamentos'
import { precoAtual, semControleEstoque } from '../lib/produto'
import { FORMAS_PAGAMENTO, type CompradorTipo, type FormaPagamento } from '../types'
import { Minus, Plus, Search, ShoppingCart, Trash2, Check, ArrowLeft, ArrowRight, Star } from 'lucide-react'
import { useEhCelular } from '../hooks/useEhCelular'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

interface RegistrarVendaSheetProps {
  open: boolean
  onClose: () => void
  vendedorAtualId?: string | null
}

interface ItemCarrinho {
  produtoId: string
  nome: string
  quantidade: number
  valorUnitario: number
  custoUnitario: number
  estoqueAtual: number
}

export function RegistrarVendaSheet({ open, onClose, vendedorAtualId }: RegistrarVendaSheetProps) {
  const toast = useToast()
  // Os cadastros abaixo vêm do DataProvider (fonte única, compartilhada por
  // todo o app), que já se mantém atualizado sozinho via realtime — não é
  // preciso buscar de novo toda vez que esta ficha abre.
  const { data: periodos } = usePeriodos()
  const { data: vendedores } = useVendedores()
  const { data: circulos } = useCirculos()
  const { data: participantes } = useParticipantes()
  const { data: equipes } = useEquipes()
  const { data: encontreiros } = useEncontreiros()
  const { data: estoque } = useEstoque()
  const { createMany } = useVendas({})
  const { create: criarPagamento } = usePagamentos()

  const [periodoId, setPeriodoId] = useState('')
  const [vendedorId, setVendedorId] = useState('')
  const [compradorTipo, setCompradorTipo] = useState<CompradorTipo>('encontrista')
  // Pais e visitantes: venda avulsa, sem informar equipe nem nome.
  const [avulso, setAvulso] = useState(false)
  const [circuloId, setCirculoId] = useState('')
  const [equipeId, setEquipeId] = useState('')
  const [compradorId, setCompradorId] = useState('')
  const [busca, setBusca] = useState('')
  const [fornecedorFiltro, setFornecedorFiltro] = useState('')
  const { data: fornecedores } = useFornecedores()
  // Celular: 1) monta o pedido  2) confere o carrinho e registra.
  const celular = useEhCelular()
  const [etapa, setEtapa] = useState<'montar' | 'conferir'>('montar')
  const montando = celular && etapa === 'montar'
  const conferindo = celular && etapa === 'conferir'
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([])
  const [saving, setSaving] = useState(false)
  // Servo: pode pagar na hora (vai para a comanda como pagamento).
  const [pago, setPago] = useState(false)
  const [forma, setForma] = useState<FormaPagamento | ''>('')

  // Pré-seleciona período (o primeiro da lista) e o vendedor atual assim que carregarem.
  useEffect(() => {
    if (!periodoId && periodos.length > 0) setPeriodoId(periodos[0].id)
  }, [periodos, periodoId])

  useEffect(() => {
    if (vendedorAtualId && !vendedorId) setVendedorId(vendedorAtualId)
  }, [vendedorAtualId, vendedorId])

  const participantesDoCirculo = useMemo(
    () => participantes.filter((p) => p.circulo_id === circuloId),
    [participantes, circuloId],
  )
  const encontreirosDaEquipe = useMemo(
    () => encontreiros.filter((e) => e.equipe_id === equipeId),
    [encontreiros, equipeId],
  )

  const cadastroAvulso = useMemo(() => encontreiros.find((e) => ehPaisAvulso(e.nome_completo)), [encontreiros])

  function resetComprador() {
    setAvulso(false)
    setCirculoId('')
    setEquipeId('')
    setCompradorId('')
    setBusca('')
    setFornecedorFiltro('')
    setCarrinho([])
    setPago(false)
    setForma('')
    setEtapa('montar')
  }

  function trocarTipo(tipo: CompradorTipo, paraAvulso = false) {
    setCompradorTipo(tipo)
    setAvulso(paraAvulso)
    // Pais e visitantes não têm comanda: já vem marcado "Pago na hora".
    setPago(paraAvulso)
    setForma('')
    setCirculoId('')
    setEquipeId(paraAvulso ? (cadastroAvulso?.equipe_id ?? '') : '')
    setCompradorId(paraAvulso ? (cadastroAvulso?.id ?? '') : '')
  }

  // Cadastro genérico carregou depois de escolher "Pais e visitantes".
  useEffect(() => {
    if (avulso && !compradorId && cadastroAvulso) {
      setCompradorId(cadastroAvulso.id)
      setEquipeId(cadastroAvulso.equipe_id ?? '')
    }
  }, [avulso, compradorId, cadastroAvulso])

  function disponivelPara(produtoIdAlvo: string, estoqueAtualDoProduto: number) {
    const jaNoCarrinho = carrinho
      .filter((i) => i.produtoId === produtoIdAlvo)
      .reduce((sum, i) => sum + i.quantidade, 0)
    return estoqueAtualDoProduto - jaNoCarrinho
  }

  // Toque no produto = +1 no carrinho. A mesma regra de antes vale: produto
  // com controle de estoque não passa do disponível; sem controle, sem limite.
  function adicionarAoCarrinho(produtoIdAlvo: string, quantidade = 1) {
    const produto = estoque.find((p) => p.id === produtoIdAlvo)
    if (!produto) {
      toast.error('Selecione um produto.')
      return
    }
    if (produto.bloqueado) {
      toast.error(`"${produto.nome}" está bloqueado para venda.`)
      return
    }
    if (quantidade < 1) {
      toast.error('Quantidade precisa ser maior que zero.')
      return
    }
    const disponivel = disponivelPara(produto.id, produto.estoque_atual)
    if (!semControleEstoque(produto) && quantidade > disponivel) {
      toast.error(`Só há ${disponivel} unidade(s) de "${produto.nome}" disponível(is).`)
      return
    }

    setCarrinho((atual) => {
      const existente = atual.find((i) => i.produtoId === produto.id)
      if (existente) {
        return atual.map((i) =>
          i.produtoId === produto.id ? { ...i, quantidade: i.quantidade + quantidade } : i,
        )
      }
      return [
        ...atual,
        {
          produtoId: produto.id,
          nome: produto.nome,
          quantidade,
          valorUnitario: precoAtual(produto),
          custoUnitario: produto.valor_compra,
          estoqueAtual: produto.estoque_atual,
        },
      ]
    })
  }

  // Ajuste direto da quantidade de um item já no carrinho (botões − / + ou digitando).
  function definirQuantidade(produtoIdAlvo: string, nova: number) {
    if (!Number.isFinite(nova)) return
    const qtd = Math.floor(nova)
    if (qtd < 1) {
      removerDoCarrinho(produtoIdAlvo)
      return
    }
    const produto = estoque.find((p) => p.id === produtoIdAlvo)
    if (produto && !semControleEstoque(produto) && qtd > produto.estoque_atual) {
      toast.error(`Só há ${produto.estoque_atual} unidade(s) de "${produto.nome}" disponível(is).`)
      setCarrinho((atual) =>
        atual.map((i) => (i.produtoId === produtoIdAlvo ? { ...i, quantidade: produto.estoque_atual } : i)),
      )
      return
    }
    setCarrinho((atual) => atual.map((i) => (i.produtoId === produtoIdAlvo ? { ...i, quantidade: qtd } : i)))
  }

  function removerDoCarrinho(produtoIdAlvo: string) {
    setCarrinho((atual) => atual.filter((i) => i.produtoId !== produtoIdAlvo))
  }

  const totalCarrinho = useMemo(
    () => carrinho.reduce((sum, i) => sum + i.quantidade * i.valorUnitario, 0),
    [carrinho],
  )

  async function handleSubmit() {
    // Período (horário) só existe para encontrista; servo compra a qualquer hora.
    if (compradorTipo === 'encontrista' && !periodoId) {
      toast.error('Selecione o período.')
      return
    }
    if (saving) return // proteção extra contra toque duplo
    if (!compradorId) {
      toast.error(avulso ? 'Cadastro "Pais e visitantes (venda avulsa)" não encontrado na aba Servos.' : compradorTipo === 'encontrista' ? 'Selecione o encontrista.' : 'Selecione o servo.')
      return
    }
    if (carrinho.length === 0) {
      toast.error('Adicione ao menos um produto ao carrinho.')
      return
    }
    const registrarPagamento = compradorTipo === 'encontreiro' && pago
    if (registrarPagamento && !forma) {
      toast.error('Selecione a forma de pagamento.')
      return
    }

    setSaving(true)
    const itens: VendaInput[] = carrinho.map((i) => ({
      periodo_id: compradorTipo === 'encontrista' ? periodoId : null,
      vendedor_id: vendedorId || null,
      produto_id: i.produtoId,
      quantidade: i.quantidade,
      valor_unitario: i.valorUnitario,
      custo_unitario: i.custoUnitario,
      comprador_tipo: compradorTipo,
      encontrista_id: compradorTipo === 'encontrista' ? compradorId : null,
      encontreiro_id: compradorTipo === 'encontreiro' ? compradorId : null,
    }))
    const res = await createMany(itens)

    if (!res.ok) {
      setSaving(false)
      toast.error(res.message || 'Não foi possível registrar a venda. Tente novamente.')
      return
    }
    if (registrarPagamento && forma) {
      const pg = await criarPagamento({
        comprador_tipo: 'encontreiro',
        encontrista_id: null,
        encontreiro_id: compradorId,
        valor: Math.round(totalCarrinho * 100) / 100,
        forma,
        vendedor_id: vendedorId || null,
      })
      setSaving(false)
      if (!pg.ok) {
        toast.error('Venda registrada, mas o pagamento NÃO foi lançado. Lance pela tela Comandas.')
        resetComprador()
        return
      }
      toast.success('Venda e pagamento registrados!')
      handleClose()
      return
    }
    setSaving(false)
    toast.success('Venda registrada!')
    // Fecha a venda e volta para o app, pronto para o próximo atendimento.
    handleClose()
  }

  function handleClose() {
    resetComprador()
    onClose()
  }

  function rolarParaTopo() {
    document.querySelector('[role="dialog"] .overflow-y-auto')?.scrollTo({ top: 0 })
  }

  // Passa para a conferência (mesmas checagens do registro, para não chegar
  // na tela final faltando o comprador ou o período).
  function irParaConferir() {
    if (compradorTipo === 'encontrista' && !periodoId) {
      toast.error('Selecione o período.')
      return
    }
    if (!compradorId) {
      toast.error(avulso ? 'Cadastro "Pais e visitantes (venda avulsa)" não encontrado na aba Servos.' : compradorTipo === 'encontrista' ? 'Selecione o encontrista.' : 'Selecione o servo.')
      return
    }
    if (carrinho.length === 0) {
      toast.error('Adicione ao menos um produto ao carrinho.')
      return
    }
    setEtapa('conferir')
    rolarParaTopo()
  }

  function voltarParaMontar() {
    setEtapa('montar')
    rolarParaTopo()
  }

  const produtosVisiveis = estoque.filter((p) => {
    if (fornecedorFiltro === 'sem' && p.fornecedor_id) return false
    if (fornecedorFiltro && fornecedorFiltro !== 'sem' && p.fornecedor_id !== fornecedorFiltro) return false
    return contemBusca(p.nome, busca)
  })
  // Favoritos primeiro (a ordem do resto não muda).
  produtosVisiveis.sort((a, b) => Number(!!b.favorito) - Number(!!a.favorito))
  const qtdNoCarrinho = (id: string) => carrinho.find((i) => i.produtoId === id)?.quantidade ?? 0
  const totalItens = carrinho.reduce((s, i) => s + i.quantidade, 0)
  // Carrinho esvaziado na conferência: volta para escolher produtos.
  useEffect(() => {
    if (etapa === 'conferir' && carrinho.length === 0) setEtapa('montar')
  }, [etapa, carrinho.length])

  const nomeComprador =
    compradorTipo === 'encontrista'
      ? participantes.find((p) => p.id === compradorId)?.nome_completo
      : encontreiros.find((e) => e.id === compradorId)?.nome_completo

  const label = 'mb-1.5 block text-xs font-medium uppercase tracking-wide text-stone-500'
  const select =
    'w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-[15px] text-stone-900 transition focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)]'
  const chip = (ativo: boolean) =>
    `flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition ${
      ativo ? 'border-brand-700 bg-brand-700 text-white shadow-warm-sm' : 'border-sand-200 bg-white text-stone-700 hover:border-sand-300 hover:bg-sand-50'
    }`
  const passo = (n: number, titulo: string, extra?: ReactNode) => (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-700">{n}</span>
        {titulo}
      </h3>
      {extra}
    </div>
  )

  return (
    <Sheet
      open={open}
      title={conferindo ? 'Conferir carrinho' : 'Registrar venda'}
      onClose={handleClose}
      size="xl"
      footer={
        <div className="flex flex-col gap-2.5">
          {compradorTipo === 'encontreiro' && !montando && (
            <div className={`rounded-xl border p-2.5 transition ${pago ? 'border-emerald-300 bg-emerald-50/60' : 'border-sand-200 bg-white'}`}>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-stone-900">
                <input
                  type="checkbox"
                  checked={pago}
                  onChange={(e) => {
                    setPago(e.target.checked)
                    if (!e.target.checked) setForma('')
                  }}
                  className="h-5 w-5 accent-emerald-600"
                />
                Pago na hora
                {pago && !forma && <span className="ml-auto text-xs font-normal text-amber-700">escolha a forma</span>}
              </label>
              {pago && (
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {FORMAS_PAGAMENTO.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setForma(f.id)}
                      aria-pressed={forma === f.id}
                      className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                        forma === f.id
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-warm-sm'
                          : 'border-sand-200 bg-white text-stone-700 hover:bg-sand-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs text-stone-500">
                {totalItens} {totalItens === 1 ? 'item' : 'itens'}
                {nomeComprador ? ` · ${nomeComprador}` : ''}
              </p>
              <p className="text-2xl font-semibold tracking-tight text-stone-900 tabular-nums">{currency.format(totalCarrinho)}</p>
            </div>
            {montando ? (
              <button
                onClick={irParaConferir}
                disabled={carrinho.length === 0}
                className="flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-warm-sm transition hover:bg-brand-800 active:scale-[0.98] disabled:bg-sand-300 disabled:text-white disabled:shadow-none"
              >
                <ShoppingCart className="h-4 w-4" />
                Ver carrinho
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex shrink-0 items-center gap-2">
                {conferindo && (
                  <button
                    onClick={voltarParaMontar}
                    disabled={saving}
                    aria-label="Voltar e adicionar mais produtos"
                    className="flex min-h-12 items-center justify-center rounded-xl border border-sand-200 bg-white px-3.5 text-stone-700 transition hover:bg-sand-50 disabled:opacity-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
              <button
                onClick={handleSubmit}
                disabled={saving || carrinho.length === 0}
                className="flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-warm-sm transition hover:bg-brand-800 active:scale-[0.98] disabled:bg-sand-300 disabled:text-white disabled:shadow-none"
              >
                {saving ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Registrando...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    Registrar venda
                  </>
                )}
              </button>
              </div>
            )}
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
       <div className={`flex min-w-0 flex-col gap-6 ${conferindo ? 'hidden' : ''}`}>
        {/* 1. Quem compra */}
        <section>
          {passo(1, 'Quem está comprando?')}
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 rounded-xl bg-sand-100 p-1">
              {([
                ['encontrista', false, 'Encontrista'],
                ['encontreiro', false, 'Servo'],
                ['encontreiro', true, 'Pais e visitantes'],
              ] as [CompradorTipo, boolean, string][]).map(([t, av, nome]) => {
                const ativo = compradorTipo === t && avulso === av
                return (
                  <button
                    key={nome}
                    onClick={() => trocarTipo(t, av)}
                    aria-pressed={ativo}
                    className={`rounded-lg px-1 py-2.5 text-sm font-semibold leading-tight transition ${
                      ativo ? 'bg-white text-brand-800 shadow-warm' : 'text-stone-500 hover:text-stone-700'
                    }`}
                  >
                    {nome}
                  </button>
                )
              })}
            </div>

            <div className={`grid gap-3 ${compradorTipo === 'encontrista' ? 'sm:grid-cols-2' : ''}`}>
              <div>
                <label className={label}>Vendedor</label>
                <select value={vendedorId} onChange={(e) => setVendedorId(e.target.value)} className={select}>
                  <option value="">Não informado</option>
                  {vendedores.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nome}
                    </option>
                  ))}
                </select>
              </div>
              {compradorTipo === 'encontrista' && (
                <div>
                  <label className={label}>Período</label>
                  <select value={periodoId} onChange={(e) => setPeriodoId(e.target.value)} className={select}>
                    <option value="" disabled>
                      Selecione
                    </option>
                    {periodos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {compradorTipo === 'encontrista' ? (
              <>
                <div>
                  <label className={label}>Círculo</label>
                  <div className="flex flex-wrap gap-1.5">
                    {circulos.map((c) => (
                      <button key={c.id} type="button" onClick={() => setCirculoId(c.id)} aria-pressed={circuloId === c.id} className={chip(circuloId === c.id)}>
                        <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white/70" style={{ backgroundColor: c.cor }} />
                        {c.nome}
                      </button>
                    ))}
                    {circulos.length === 0 && <p className="text-xs text-stone-400">Carregando círculos...</p>}
                  </div>
                </div>
                {circuloId && (
                  <div>
                    <label className={label}>Encontrista</label>
                    <select value={compradorId} onChange={(e) => setCompradorId(e.target.value)} className={select}>
                      <option value="" disabled>
                        {participantesDoCirculo.length === 0 ? 'Nenhum encontrista nesse círculo' : 'Selecione o nome'}
                      </option>
                      {participantesDoCirculo.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome_completo}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            ) : avulso ? (
              <p className="rounded-lg bg-brand-50 px-3 py-2.5 text-sm text-brand-800 ring-1 ring-brand-100">
                {cadastroAvulso
                  ? <>Venda para <b>pais e visitantes</b>: não precisa informar o nome, é só escolher os produtos.</>
                  : <>Falta o cadastro genérico <b>{NOME_PAIS_AVULSO}</b> na aba Servos (equipe Pais).</>}
              </p>
            ) : (
              <>
                <div>
                  <label className={label}>Equipe</label>
                  <select
                    value={equipeId}
                    onChange={(e) => {
                      setEquipeId(e.target.value)
                      // Equipe "Pais": já seleciona o cadastro genérico (sem identificar a pessoa).
                      const eq = equipes.find((x) => x.id === e.target.value)
                      const avulso = ehEquipePais(eq?.nome)
                        ? encontreiros.find((x) => x.equipe_id === e.target.value && ehPaisAvulso(x.nome_completo))
                        : undefined
                      setCompradorId(avulso?.id ?? '')
                    }}
                    className={select}
                  >
                    <option value="" disabled>
                      {equipes.length === 0 ? 'Nenhuma equipe cadastrada ainda' : 'Selecione a equipe'}
                    </option>
                    {equipes.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.nome}
                      </option>
                    ))}
                  </select>
                </div>
                {equipeId && ehEquipePais(equipes.find((x) => x.id === equipeId)?.nome) && (
                  <p className="-mb-1 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    Venda para <b>pais e visitantes</b>: não precisa informar a pessoa ("{NOME_PAIS_AVULSO}" já vem selecionado).
                    {!encontreirosDaEquipe.some((x) => ehPaisAvulso(x.nome_completo)) && (
                      <> Falta o cadastro genérico com "venda avulsa" no nome nesta equipe.</>
                    )}
                  </p>
                )}
                {equipeId && (
                  <div>
                    <label className={label}>{ehEquipePais(equipes.find((x) => x.id === equipeId)?.nome) ? 'Pai/mãe (opcional)' : 'Servo'}</label>
                    <select value={compradorId} onChange={(e) => setCompradorId(e.target.value)} className={select}>
                      <option value="" disabled>
                        {encontreirosDaEquipe.length === 0 ? 'Nenhum servo nessa equipe' : 'Selecione o nome'}
                      </option>
                      {encontreirosDaEquipe.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.nome_completo}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* 2. Produtos */}
        <section>
          {passo(
            2,
            'Produtos',
            <>
              <span className={`text-xs text-stone-400 ${carrinho.length > 0 ? 'hidden sm:inline' : ''}`}>toque para adicionar</span>
              {montando && carrinho.length > 0 && (
                <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                  {totalItens} no carrinho
                </span>
              )}
            </>,
          )}
          <div className="mb-2.5 grid gap-2 sm:grid-cols-2">
            <select
              value={fornecedorFiltro}
              onChange={(e) => setFornecedorFiltro(e.target.value)}
              aria-label="Filtrar produtos por fornecedor"
              className={`${select} ${fornecedorFiltro ? 'border-brand-300 bg-brand-50/50 font-medium text-brand-900' : ''}`}
            >
              <option value="">Todos os fornecedores</option>
              <option value="sem">Produtos sem fornecedor</option>
              {fornecedores.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto..." className={`${select} pl-9`} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:max-h-64 sm:grid-cols-2 sm:overflow-y-auto sm:overscroll-contain sm:pr-0.5 lg:max-h-[42dvh]">
            {produtosVisiveis.map((p) => {
              const livre = semControleEstoque(p)
              const disp = disponivelPara(p.id, p.estoque_atual)
              const esgotado = !livre && disp <= 0
              const bloq = !!p.bloqueado
              const noCarrinho = qtdNoCarrinho(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={esgotado || bloq}
                  onClick={() => adicionarAoCarrinho(p.id)}
                  className={`group flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                    noCarrinho ? 'border-brand-300 bg-brand-50/60' : 'border-sand-200 bg-white hover:border-sand-300 hover:bg-sand-50'
                  } disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium leading-snug text-stone-900">
                      {p.favorito && <Star className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-amber-500" fill="currentColor" aria-label="Favorito" />}
                      {p.nome}
                    </span>
                    <span className="block text-xs text-stone-500">
                      {bloq ? 'Bloqueado para venda' : esgotado ? 'Esgotado' : livre ? 'Sem limite' : `${disp} disponíve${disp === 1 ? 'l' : 'is'}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-semibold text-stone-900 tabular-nums">{currency.format(precoAtual(p))}</span>
                    {noCarrinho > 0 ? (
                      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-700 px-1.5 text-xs font-semibold text-white">
                        {noCarrinho}
                      </span>
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sand-100 text-stone-500 transition group-hover:bg-brand-700 group-hover:text-white">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
            {produtosVisiveis.length === 0 && (
              <p className="col-span-full py-6 text-center text-sm text-stone-400">
                {estoque.length === 0 ? 'Nenhum produto cadastrado.' : 'Nenhum produto encontrado.'}
              </p>
            )}
          </div>
        </section>

       </div>
        {/* 3. Carrinho (coluna da direita no computador) */}
        <section id="carrinho-venda" className={`scroll-mt-2 lg:sticky lg:top-0 lg:self-start ${montando ? 'hidden' : ''}`}>
          {conferindo && (
            <div className="mb-4 rounded-xl border border-sand-200 bg-sand-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-stone-500">Comprador</p>
              <p className="mt-0.5 text-base font-semibold text-stone-900">{nomeComprador ?? '—'}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-600">
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ${compradorTipo === 'encontrista' ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-800'}`}>
                  {compradorTipo === 'encontrista' ? 'Encontrista' : avulso ? 'Pais e visitantes' : 'Servo'}
                </span>
                {compradorTipo === 'encontrista' ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: circulos.find((c) => c.id === circuloId)?.cor ?? '#d3cdc3' }} />
                      Círculo {circulos.find((c) => c.id === circuloId)?.nome ?? '—'}
                    </span>
                    <span>· {periodos.find((p) => p.id === periodoId)?.nome ?? '—'}</span>
                  </>
                ) : avulso ? null : (
                  <span>Equipe {equipes.find((e) => e.id === equipeId)?.nome ?? '—'}</span>
                )}
                {vendedorId && <span>· Vendedor: {vendedores.find((v) => v.id === vendedorId)?.nome}</span>}
              </p>
              <button onClick={voltarParaMontar} className="mt-2 text-xs font-semibold text-brand-700 hover:underline">
                Alterar comprador ou adicionar produtos
              </button>
            </div>
          )}
          {passo(
            3,
            'Carrinho',
            carrinho.length > 0 ? (
              <span className="text-xs text-stone-500">
                {totalItens} {totalItens === 1 ? 'item' : 'itens'}
              </span>
            ) : undefined,
          )}
          {carrinho.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sand-300 py-7 text-center">
              <ShoppingCart className="mb-1.5 h-5 w-5 text-stone-300" />
              <p className="text-sm text-stone-400">Carrinho vazio</p>
            </div>
          ) : (
            <ul className="divide-y divide-sand-100 overflow-hidden rounded-xl border border-sand-200 bg-white">
              {carrinho.map((i) => (
                <li key={i.produtoId} className="px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 text-sm font-medium leading-snug text-stone-900">{i.nome}</p>
                    <span className="shrink-0 text-sm font-semibold text-stone-900 tabular-nums">
                      {currency.format(i.quantidade * i.valorUnitario)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="text-xs text-stone-500 tabular-nums">{currency.format(i.valorUnitario)} cada</p>
                    <div className="flex items-center gap-1">
                      <div className="flex items-center rounded-lg border border-sand-200 bg-white">
                        <button
                          type="button"
                          onClick={() => definirQuantidade(i.produtoId, i.quantidade - 1)}
                          aria-label={`Diminuir ${i.nome}`}
                          className="flex h-9 w-9 items-center justify-center text-stone-500 hover:bg-sand-50"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          value={i.quantidade}
                          onChange={(e) => definirQuantidade(i.produtoId, Number(e.target.value))}
                          aria-label={`Quantidade de ${i.nome}`}
                          className="h-9 w-11 border-x border-sand-200 bg-transparent text-center text-sm font-semibold text-stone-900 [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() => adicionarAoCarrinho(i.produtoId)}
                          aria-label={`Aumentar ${i.nome}`}
                          className="flex h-9 w-9 items-center justify-center text-stone-500 hover:bg-sand-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        onClick={() => removerDoCarrinho(i.produtoId)}
                        aria-label={`Remover ${i.nome}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-300 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  )
}
