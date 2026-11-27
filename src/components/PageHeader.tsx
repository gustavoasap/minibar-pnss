import type { ReactNode } from 'react'

interface PageHeaderProps {
  icon: React.ComponentType<{ className?: string }>
  title: string
  subtitle: string
  actions?: ReactNode
}

// Cabeçalho padrão das telas: título forte, subtítulo discreto e ações à direita.
export function PageHeader({ icon: Icon, title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="flex min-w-0 items-center gap-3">
        <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sand-200 bg-white text-brand-600 shadow-warm-sm sm:flex">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl">{title}</h2>
          <p className="mt-0.5 truncate text-sm text-stone-500">{subtitle}</p>
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
