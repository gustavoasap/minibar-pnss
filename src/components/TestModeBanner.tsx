import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { sairDoModoTeste } from '../lib/supabase'
import { limparDadosTeste } from '../lib/fakeSupabase'
import { ConfirmDialog } from './ConfirmDialog'

export function TestModeBanner() {
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-gold-400 px-3 py-1.5 text-center text-xs font-medium text-stone-900">
      <span className="flex items-center gap-1.5">
        <FlaskConical className="h-3.5 w-3.5 shrink-0" />
        Modo de teste — dados salvos só neste navegador, não sincronizam com outros celulares.
      </span>
      <span className="flex items-center gap-2">
        <button onClick={() => setConfirmOpen(true)} className="shrink-0 underline underline-offset-2">
          Limpar dados de teste
        </button>
        <span className="shrink-0">·</span>
        <button onClick={sairDoModoTeste} className="shrink-0 underline underline-offset-2">
          Sair do modo de teste
        </button>
      </span>

      <ConfirmDialog
        open={confirmOpen}
        title="Limpar dados de teste?"
        description="Todos os produtos, vendedores, círculos e encontristas cadastrados neste modo de teste serão apagados. Essa ação não pode ser desfeita."
        confirmLabel="Limpar"
        onConfirm={() => {
          limparDadosTeste()
          location.reload()
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}
