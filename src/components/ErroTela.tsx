import { Component, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'

// Se uma tela falhar ao abrir (ex.: sem internet), mostra um aviso com botão
// para tentar de novo, em vez de deixar o app em branco.
export class ErroTela extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false }
  static getDerivedStateFromError() {
    return { erro: true }
  }
  render() {
    if (!this.state.erro) return this.props.children
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-16 text-center">
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <RefreshCw className="h-6 w-6" />
        </span>
        <p className="text-base font-semibold text-stone-900">Não foi possível abrir esta tela</p>
        <p className="mt-1 text-sm text-stone-500">A conexão oscilou ou o app foi atualizado. Toque para carregar de novo.</p>
        <button onClick={() => location.reload()} className="mt-4 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white">
          Carregar de novo
        </button>
      </div>
    )
  }
}
