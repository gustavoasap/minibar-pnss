import { useState } from 'react'
import { Receipt } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { RelatorioComandas } from '../components/RelatorioComandas'
import { ComandaDetalhe } from '../components/ComandaDetalhe'
import { SelectComCor } from '../components/SelectComCor'
import { useCirculos } from '../hooks/useCirculos'
import { useEquipes } from '../hooks/useEquipes'
import { useParticipantes } from '../hooks/useParticipantes'
import { useEncontreiros } from '../hooks/useEncontreiros'
import type { CompradorTipo } from '../types'

const selectCls =
  'w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 shadow-warm-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'

export function ComandasPage() {
  const { data: circulos } = useCirculos()
  const { data: equipes } = useEquipes()
  const { data: participantes } = useParticipantes()
  const { data: encontreiros } = useEncontreiros()

  const [tipo, setTipo] = useState<CompradorTipo>('encontrista')
  const [grupoId, setGrupoId] = useState('')
  const [pessoaId, setPessoaId] = useState('')

  const pessoas =
    tipo === 'encontrista'
      ? participantes.filter((p) => p.circulo_id === grupoId).map((p) => ({ id: p.id, nome: p.nome_completo }))
      : encontreiros.filter((e) => e.equipe_id === grupoId).map((e) => ({ id: e.id, nome: e.nome_completo }))
  const pessoa = pessoas.find((p) => p.id === pessoaId)

  function trocarTipo(novo: CompradorTipo) {
    setTipo(novo)
    setGrupoId('')
    setPessoaId('')
  }

  const botao = (t: CompradorTipo, label: string) => (
    <button
      onClick={() => trocarTipo(t)}
      className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
        tipo === t ? 'bg-white text-brand-800 shadow-warm' : 'text-stone-500 hover:text-stone-800'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="w-full max-w-3xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <PageHeader icon={Receipt} title="Comandas" subtitle="Compras, pagamentos e valor a pagar" />

      <RelatorioComandas />

      <div className="mb-5 flex flex-col gap-3 rounded-[var(--radius-card)] border border-sand-200 bg-white p-3.5 shadow-warm-sm sm:p-4">
        <div className="flex rounded-xl bg-sand-100 p-1">
          {botao('encontrista', 'Encontrista')}
          {botao('encontreiro', 'Servo')}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">
              {tipo === 'encontrista' ? 'Círculo' : 'Equipe'}
            </label>
            {tipo === 'encontrista' ? (
              <SelectComCor
                value={grupoId}
                onChange={(id) => {
                  setGrupoId(id)
                  setPessoaId('')
                }}
                opcoes={circulos}
                placeholder="Selecione o círculo"
                ariaLabel="Círculo"
              />
            ) : (
              <select
                value={grupoId}
                onChange={(e) => {
                  setGrupoId(e.target.value)
                  setPessoaId('')
                }}
                className={selectCls}
              >
                <option value="">Selecione a equipe</option>
                {equipes.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">Nome</label>
            <select
              value={pessoaId}
              onChange={(e) => setPessoaId(e.target.value)}
              disabled={!grupoId}
              className={`${selectCls} disabled:opacity-50`}
            >
              <option value="">
                {!grupoId ? 'Escolha antes o grupo' : pessoas.length === 0 ? 'Ninguém cadastrado aqui' : 'Selecione o nome'}
              </option>
              {pessoas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {pessoa ? (
        <>
          <h2 className="mb-3 text-lg font-semibold text-stone-900">{pessoa.nome}</h2>
          <ComandaDetalhe key={pessoa.id} tipo={tipo} pessoaId={pessoa.id} nome={pessoa.nome} />
        </>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-white/50 py-14 text-center">
          <Receipt className="mb-2 h-8 w-8 text-stone-300" />
          <p className="text-sm text-stone-400">Selecione a pessoa para ver a comanda.</p>
        </div>
      )}
    </div>
  )
}
