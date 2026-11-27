import { useState } from 'react'
import { ChevronDown, Copy } from 'lucide-react'
import type { GrupoDuplicado } from '../hooks/useDuplicados'

// Aviso com a lista de nomes duplicados e onde cada um está cadastrado.
export function AvisoDuplicados({ grupos, filtro }: { grupos: GrupoDuplicado[]; filtro?: 'encontrista' | 'servo' }) {
  const lista = filtro ? grupos.filter((g) => g.ocorrencias.some((o) => o.tipo === filtro)) : grupos
  const [aberto, setAberto] = useState(false)
  if (lista.length === 0) return null
  const visiveis = aberto ? lista : lista.slice(0, 3)
  return (
    <div role="alert" className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-3 text-sm text-orange-950">
      <div className="flex items-start gap-2.5">
        <Copy className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
        <div className="min-w-0 flex-1">
          <p>
            <b>
              {lista.length} nome{lista.length > 1 ? 's' : ''} cadastrado{lista.length > 1 ? 's' : ''} mais de uma vez
            </b>{' '}
            (mesmo nome completo). Confira se é a mesma pessoa e remova o cadastro repetido.
          </p>
          <ul className="mt-2 space-y-1.5">
            {visiveis.map((g) => (
              <li key={g.chave} className="rounded-lg bg-white/80 px-2.5 py-2 ring-1 ring-orange-100">
                <p className="font-semibold">{g.nome}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {g.ocorrencias.map((o) => (
                    <span key={`${o.tipo}-${o.id}`} className="inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-0.5 text-xs text-stone-700 ring-1 ring-sand-200">
                      <span className={`font-semibold ${o.tipo === 'servo' ? 'text-amber-700' : 'text-sky-700'}`}>{o.tipo === 'servo' ? 'Servo' : 'Encontrista'}</span>
                      {o.cor && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: o.cor }} />}
                      {o.grupo}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {lista.length > 3 && (
            <button onClick={() => setAberto((a) => !a)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-orange-800 hover:underline">
              {aberto ? 'Mostrar menos' : `Ver todos (${lista.length})`}
              <ChevronDown className={`h-3.5 w-3.5 transition ${aberto ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
