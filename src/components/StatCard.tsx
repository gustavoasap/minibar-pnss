import { ArrowUpRight } from 'lucide-react'

const TONES = {
  brand: 'text-brand-600 bg-brand-50',
  gold: 'text-gold-600 bg-[#faf5e4]',
  emerald: 'text-white bg-emerald-600',
  rose: 'text-rose-600 bg-rose-50',
  stone: 'text-stone-600 bg-sand-100',
} as const

interface StatCardProps {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  tone?: keyof typeof TONES
  /** texto pequeno abaixo do valor */
  hint?: string
  /** Se informado, o ícone vira atalho (ex.: abrir o relatório). */
  onClick?: () => void
  linkLabel?: string
}

// Indicador (KPI): rótulo pequeno, valor grande, ícone discreto (ou atalho).
export function StatCard({ icon: Icon, label, value, tone = 'brand', hint, onClick, linkLabel }: StatCardProps) {
  const icone = (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${TONES[tone]} ${
        onClick ? 'group-hover:scale-105 group-hover:shadow-warm' : ''
      }`}
    >
      <Icon className="h-5 w-5" />
    </span>
  )
  return (
    <div className="group min-w-0 rounded-[var(--radius-card)] border border-sand-200 bg-white p-3.5 shadow-warm-sm sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 pt-0.5 text-[11px] font-medium uppercase leading-tight tracking-wide text-stone-500 sm:text-xs">{label}</p>
        {onClick ? (
          <button
            onClick={onClick}
            title={linkLabel ?? 'Ver relatório'}
            aria-label={linkLabel ?? `Ver relatório de ${label}`}
            className="relative -m-1 rounded-xl p-1"
          >
            {icone}
            <ArrowUpRight className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full bg-white text-stone-500 shadow-warm-sm" />
          </button>
        ) : (
          icone
        )}
      </div>
      <p className="mt-1.5 truncate text-lg font-semibold tracking-tight text-stone-900 tabular-nums sm:mt-2 sm:text-2xl">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-stone-500">{hint}</p>}
    </div>
  )
}
