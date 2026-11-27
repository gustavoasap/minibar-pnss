import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

interface Opcao {
  id: string
  nome: string
  cor?: string
}

interface Props {
  value: string
  onChange: (id: string) => void
  opcoes: Opcao[]
  placeholder: string
  ariaLabel?: string
}

// Caixa de seleção que mostra a bolinha com a cor antes do nome (ex.: círculos).
export function SelectComCor({ value, onChange, opcoes, placeholder, ariaLabel }: Props) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const atual = opcoes.find((o) => o.id === value)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label={ariaLabel}
        className="flex w-full items-center gap-2 rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-left text-[15px] text-stone-900 shadow-warm-sm transition focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-[var(--ring)]"
      >
        {atual?.cor && <span className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: atual.cor, boxShadow: '0 0 0 1px rgba(0,0,0,.08)' }} />}
        <span className={`flex-1 truncate ${atual ? '' : 'text-stone-500'}`}>{atual?.nome ?? placeholder}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-stone-500 transition ${aberto ? 'rotate-180' : ''}`} />
      </button>
      {aberto && (
        <ul
          role="listbox"
          className="anim-pop absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-sand-200 bg-white py-1 shadow-warm-lg"
        >
          {opcoes.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                role="option"
                aria-selected={o.id === value}
                onClick={() => {
                  onChange(o.id)
                  setAberto(false)
                }}
                className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[15px] transition hover:bg-sand-50 ${
                  o.id === value ? 'font-medium text-brand-800' : 'text-stone-800'
                }`}
              >
                {o.cor && <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: o.cor }} />}
                <span className="flex-1 truncate">{o.nome}</span>
                {o.id === value && <Check className="h-4 w-4 text-brand-600" />}
              </button>
            </li>
          ))}
          {opcoes.length === 0 && <li className="px-3 py-2.5 text-sm text-stone-400">Nenhuma opção</li>}
        </ul>
      )}
    </div>
  )
}
