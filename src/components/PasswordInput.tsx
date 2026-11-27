import { useState, type KeyboardEventHandler } from 'react'
import { Eye, EyeOff } from 'lucide-react'

interface PasswordInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  autoFocus?: boolean
  autoComplete?: string
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
  // Usado na confirmação de senha: obriga a pessoa a digitar de novo, sem
  // colar (Ctrl+V, botão direito > colar, arrastar texto).
  bloquearColar?: boolean
}

const CLASSE =
  'w-full rounded-xl border border-sand-200 bg-white py-2.5 pl-3 pr-11 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'

export function PasswordInput({
  value,
  onChange,
  placeholder,
  autoFocus,
  autoComplete = 'off',
  onKeyDown,
  bloquearColar,
}: PasswordInputProps) {
  const [visivel, setVisivel] = useState(false)

  return (
    <div className="relative">
      <input
        type={visivel ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        onKeyDown={onKeyDown}
        onPaste={bloquearColar ? (e) => e.preventDefault() : undefined}
        onDrop={bloquearColar ? (e) => e.preventDefault() : undefined}
        className={CLASSE}
      />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        tabIndex={-1}
        title={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-stone-400 hover:bg-sand-100 hover:text-stone-600"
      >
        {visivel ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}
