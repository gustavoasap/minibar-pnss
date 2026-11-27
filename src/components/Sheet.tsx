import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** largura no computador */
  size?: 'md' | 'lg' | 'xl'
}

// Janela padrão: folha inferior no celular, diálogo centralizado no computador.
export function Sheet({ open, title, onClose, children, footer, size = 'md' }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-stone-950/40" onClick={onClose} />
      <div
        className={`anim-up relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-warm-lg ring-1 ring-black/5 sm:max-h-[88dvh] sm:rounded-2xl ${
          size === 'xl' ? 'sm:max-w-2xl lg:max-w-5xl' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        }`}
      >
        <div className="flex justify-center pt-2 sm:hidden">
          <span className="h-1 w-9 rounded-full bg-sand-300" />
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-sand-200 px-4 py-3 sm:px-5 sm:py-4">
          <h2 className="truncate text-base font-semibold text-stone-900 sm:text-lg">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="-mr-1 rounded-lg p-2 text-stone-400 transition hover:bg-sand-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
        {footer && (
          <div className="border-t border-sand-200 bg-sand-50 px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-5 sm:py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
