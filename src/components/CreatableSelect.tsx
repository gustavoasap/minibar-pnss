import { useState } from 'react'
import { Plus } from 'lucide-react'

interface Option {
  id: string
  nome: string
}

interface CreatableSelectProps {
  label: string
  value: string
  onChange: (id: string) => void
  options: Option[]
  onCreate: (nome: string) => Promise<Option | null>
  placeholder: string
  newLabel: string
}

export function CreatableSelect({
  label,
  value,
  onChange,
  options,
  onCreate,
  placeholder,
  newLabel,
}: CreatableSelectProps) {
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleCreate() {
    const nome = draft.trim()
    if (!nome) return
    setSaving(true)
    const created = await onCreate(nome)
    setSaving(false)
    if (created) {
      onChange(created.id)
      setDraft('')
      setCreating(false)
    }
  }

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-stone-700">{label}</label>
      {!creating ? (
        <div className="flex gap-2">
          <select
            value={value}
            onChange={(e) => {
              if (e.target.value === '__new__') {
                setCreating(true)
              } else {
                onChange(e.target.value)
              }
            }}
            className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="" disabled>
              {placeholder}
            </option>
            {options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.nome}
              </option>
            ))}
            <option value="__new__">{newLabel}</option>
          </select>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleCreate()
              }
            }}
            placeholder="Nome"
            className="w-full rounded-xl border border-brand-200 bg-brand-50/40 px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          <button
            type="button"
            onClick={handleCreate}
            disabled={saving || !draft.trim()}
            className="flex shrink-0 items-center gap-1 rounded-xl bg-brand-600 px-3 py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            OK
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(false)
              setDraft('')
            }}
            className="shrink-0 rounded-xl px-3 py-2.5 text-sm font-medium text-stone-500 hover:bg-sand-100"
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  )
}
