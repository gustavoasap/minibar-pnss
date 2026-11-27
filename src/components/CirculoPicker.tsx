import type { Circulo } from '../types'

export function CirculoDot({ cor, size = 10 }: { cor: string; size?: number }) {
  return (
    <span
      className="inline-block shrink-0 rounded-full ring-2 ring-white"
      style={{ backgroundColor: cor, width: size, height: size }}
    />
  )
}

interface CirculoPickerProps {
  value: string
  onChange: (id: string) => void
  circulos: Circulo[]
}

export function CirculoPicker({ value, onChange, circulos }: CirculoPickerProps) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-stone-700">Círculo</label>
      <div className="flex flex-wrap gap-2">
        {circulos.map((c) => (
          <button
            type="button"
            key={c.id}
            onClick={() => onChange(c.id)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium shadow-warm-sm transition ${
              value === c.id
                ? 'border-transparent bg-brand-800 text-white'
                : 'border-sand-200 bg-white text-stone-700 hover:border-stone-300'
            }`}
          >
            <CirculoDot cor={c.cor} />
            {c.nome}
          </button>
        ))}
      </div>
      {circulos.length === 0 && (
        <p className="mt-1.5 text-xs text-stone-400">Carregando círculos...</p>
      )}
    </div>
  )
}
