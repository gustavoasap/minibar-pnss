import { useState } from 'react'
import { useToast } from './Toast'
import { cnpjValido, formatarCnpj } from '../lib/cnpj'
import type { Fornecedor } from '../types'

const inputCls =
  'w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'

interface Props {
  value: string
  onChange: (id: string) => void
  options: Fornecedor[]
  onCreate: (nome: string, cnpj: string | null) => Promise<Fornecedor | null>
}

// Seleção de fornecedor com cadastro rápido, exigindo nome + CNPJ válido.
export function FornecedorSelect({ value, onChange, options, onCreate }: Props) {
  const toast = useToast()
  const [creating, setCreating] = useState(false)
  const [nome, setNome] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleCreate() {
    if (!nome.trim()) {
      toast.error('Informe o nome do fornecedor.')
      return
    }
    // CNPJ é opcional; se for informado, precisa ser válido.
    if (cnpj.trim() && !cnpjValido(cnpj)) {
      toast.error('CNPJ inválido. Confira os 14 caracteres ou deixe em branco.')
      return
    }
    setSaving(true)
    const created = await onCreate(nome.trim(), cnpj.trim() ? formatarCnpj(cnpj) : null)
    setSaving(false)
    if (!created) {
      toast.error('Não foi possível cadastrar. Verifique se o nome ou CNPJ já existe.')
      return
    }
    onChange(created.id)
    setNome('')
    setCnpj('')
    setCreating(false)
  }

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-stone-700">Fornecedor</label>
      {!creating ? (
        <select
          value={value}
          onChange={(e) => (e.target.value === '__new__' ? setCreating(true) : onChange(e.target.value))}
          className={inputCls}
        >
          <option value="" disabled>
            Selecione o fornecedor
          </option>
          {options.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
              {f.cnpj ? ` — ${f.cnpj}` : ''}
            </option>
          ))}
          <option value="__new__">+ Cadastrar novo fornecedor</option>
        </select>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border border-sand-200 bg-sand-50/60 p-3">
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome / razão social" className={inputCls} />
          <input
            value={cnpj}
            onChange={(e) => setCnpj(formatarCnpj(e.target.value))}
            placeholder="CNPJ (opcional)"
            autoCapitalize="characters"
            className={inputCls}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="flex-1 rounded-xl border border-sand-200 bg-white px-3 py-2 text-sm font-medium text-stone-600"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={saving}
              className="flex-1 rounded-xl bg-brand-700 hover:bg-brand-800 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Cadastrar'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
