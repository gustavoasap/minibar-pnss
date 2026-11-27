import { Sheet } from './Sheet'
import { ComandaDetalhe } from './ComandaDetalhe'

interface ComandaSheetProps {
  open: boolean
  onClose: () => void
  tipo: 'encontrista' | 'encontreiro'
  nome: string
  encontristaId?: string
  encontreiroId?: string
}

export function ComandaSheet({ open, onClose, tipo, nome, encontristaId, encontreiroId }: ComandaSheetProps) {
  const pessoaId = tipo === 'encontrista' ? encontristaId : encontreiroId
  return (
    <Sheet open={open} title={`Comanda de ${nome}`} onClose={onClose}>
      {open && pessoaId && <ComandaDetalhe key={pessoaId} tipo={tipo} pessoaId={pessoaId} nome={nome} />}
    </Sheet>
  )
}
