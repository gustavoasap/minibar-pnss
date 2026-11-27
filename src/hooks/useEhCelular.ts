import { useEffect, useState } from 'react'

// Telas em que o carrinho NÃO aparece ao lado dos produtos (celular e tablet
// em pé). No computador (>= 1024px) o carrinho fica na coluna da direita.
const CONSULTA = '(max-width: 1023px)'

export function useEhCelular(): boolean {
  const [celular, setCelular] = useState(() => typeof window !== 'undefined' && window.matchMedia(CONSULTA).matches)
  useEffect(() => {
    const mq = window.matchMedia(CONSULTA)
    const onChange = () => setCelular(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return celular
}
