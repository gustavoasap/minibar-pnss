import { lazy, type ComponentType } from 'react'

const CHAVE = 'retiro-vendas:recarregou-por-versao'

// Carrega uma tela sob demanda. Se o arquivo não vier (internet oscilando ou
// o app foi atualizado e o celular ainda está com a versão antiga aberta —
// erro "Load failed"), tenta de novo e, se ainda falhar, recarrega a página
// uma única vez para pegar a versão nova.
export function lazyComRetry<T extends ComponentType<any>>(carregar: () => Promise<{ default: T }>) {
  return lazy(async () => {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      try {
        const m = await carregar()
        try {
          sessionStorage.removeItem(CHAVE)
        } catch {
          /* ignora */
        }
        return m
      } catch (e) {
        if (tentativa < 2) await new Promise((r) => setTimeout(r, 600 * (tentativa + 1)))
        else {
          let jaRecarregou = false
          try {
            jaRecarregou = sessionStorage.getItem(CHAVE) === '1'
            sessionStorage.setItem(CHAVE, '1')
          } catch {
            /* ignora */
          }
          if (!jaRecarregou) {
            location.reload()
            return new Promise<{ default: T }>(() => {})
          }
          throw e
        }
      }
    }
    throw new Error('Não foi possível carregar a tela.')
  })
}
