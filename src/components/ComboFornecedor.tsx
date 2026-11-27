import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'

interface Props {
  /** texto do filtro (nome do fornecedor ou parte dele); '' = todos */
  value: string
  onChange: (valor: string) => void
  opcoes: string[]
  placeholder?: string
  className?: string
  ariaLabel?: string
}

const norm = (s: string) =>
  s
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

// Caixa "digite ou selecione": ao abrir mostra TODOS os fornecedores (mesmo
// com um já escolhido); digitando, filtra a lista. "Todos os fornecedores"
// e o X limpam o filtro.
export function ComboFornecedor({ value, onChange, opcoes, placeholder = 'Fornecedor', className = '', ariaLabel = 'Filtrar por fornecedor' }: Props) {
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState(value)
  const [digitando, setDigitando] = useState(false)
  const [ativo, setAtivo] = useState(-1)
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // A lista abre "por cima" (posição fixa), para não ser cortada pela tabela.
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null)

  useEffect(() => {
    if (!aberto) return
    const medir = () => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const espacoAbaixo = window.innerHeight - r.bottom - 12
      setPos({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 224), maxH: Math.max(160, Math.min(288, espacoAbaixo)) })
    }
    medir()
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    return () => {
      window.removeEventListener('resize', medir)
      window.removeEventListener('scroll', medir, true)
    }
  }, [aberto])

  useEffect(() => {
    if (!aberto) setTexto(value)
  }, [value, aberto])

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) fechar()
    }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  })

  const lista = digitando && texto.trim() ? opcoes.filter((o) => norm(o).includes(norm(texto.trim()))) : opcoes
  const itens: { rotulo: string; valor: string }[] = [{ rotulo: 'Todos os fornecedores', valor: '' }, ...lista.map((o) => ({ rotulo: o, valor: o }))]

  function abrir() {
    setAberto(true)
    setDigitando(false)
    setAtivo(-1)
  }
  function fechar() {
    setAberto(false)
    setDigitando(false)
    // texto digitado e não escolhido vira filtro "contém"
    if (texto !== value) onChange(texto.trim())
  }
  function escolher(v: string) {
    onChange(v)
    setTexto(v)
    setAberto(false)
    setDigitando(false)
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      <input
        ref={inputRef}
        value={aberto ? texto : value}
        onFocus={abrir}
        onClick={() => !aberto && abrir()}
        onChange={(e) => {
          setTexto(e.target.value)
          onChange(e.target.value) // filtra a tabela enquanto digita
          setDigitando(true)
          setAberto(true)
          setAtivo(-1)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setAberto(true)
            setAtivo((a) => Math.min(itens.length - 1, a + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setAtivo((a) => Math.max(0, a - 1))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (ativo >= 0) escolher(itens[ativo].valor)
            else if (digitando && lista.length === 1) escolher(lista[0])
            else escolher(texto.trim())
            inputRef.current?.blur()
          } else if (e.key === 'Escape') {
            setTexto(value)
            setAberto(false)
            setDigitando(false)
            inputRef.current?.blur()
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        role="combobox"
        aria-expanded={aberto}
        aria-autocomplete="list"
        className={`h-9 w-full rounded-lg border bg-white pl-2.5 pr-14 text-sm font-normal normal-case tracking-normal text-stone-800 placeholder:text-stone-500 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)] ${
          value ? 'border-brand-300 bg-brand-50/40 font-medium text-brand-900' : 'border-sand-200'
        }`}
      />
      <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
        {value && (
          <button
            type="button"
            onClick={() => escolher('')}
            aria-label="Limpar filtro de fornecedor"
            title="Limpar filtro"
            className="rounded-md p-1 text-stone-400 hover:bg-sand-100 hover:text-stone-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => (aberto ? fechar() : (inputRef.current?.focus(), abrir()))}
          aria-label="Abrir lista de fornecedores"
          className="rounded-md p-1 text-stone-400 hover:text-stone-700"
        >
          <ChevronDown className={`h-4 w-4 transition ${aberto ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {aberto && pos && (
        <ul
          role="listbox"
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH }}
          className="anim-pop z-50 overflow-auto overscroll-contain rounded-xl border border-sand-200 bg-white py-1 text-left shadow-warm-lg"
        >
          {itens.map((it, i) => {
            const selecionado = it.valor === value
            return (
              <li key={it.rotulo}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selecionado}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => escolher(it.valor)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm normal-case tracking-normal transition ${
                    i === ativo ? 'bg-sand-100' : 'hover:bg-sand-50'
                  } ${it.valor === '' ? 'border-b border-sand-100 text-stone-500' : 'text-stone-800'} ${selecionado ? 'font-semibold text-brand-800' : 'font-normal'}`}
                >
                  <span className="flex-1 truncate">{it.rotulo}</span>
                  {selecionado && <Check className="h-4 w-4 text-brand-600" />}
                </button>
              </li>
            )
          })}
          {lista.length === 0 && <li className="px-3 py-2 text-sm font-normal normal-case text-stone-400">Nenhum fornecedor com esse nome</li>}
        </ul>
      )}
    </div>
  )
}
