import { useEffect } from 'react'
import { backendMode, sairDaConta } from '../lib/supabase'

// Segurança: sem nenhum toque/clique/tecla por esse tempo, a conta é
// desconectada (ex: celular esquecido aberto em cima da mesa do minibar).
export const MINUTOS_INATIVIDADE = 30
const LIMITE_MS = MINUTOS_INATIVIDADE * 60_000
const CHAVE = 'retiro-vendas:ultima-atividade'
export const CHAVE_AVISO_INATIVIDADE = 'retiro-vendas:saiu-por-inatividade'

function agora() {
  return Date.now()
}
function lerUltima(): number {
  try {
    return Number(localStorage.getItem(CHAVE)) || agora()
  } catch {
    return agora()
  }
}
function marcar() {
  try {
    localStorage.setItem(CHAVE, String(agora()))
  } catch {
    /* ignora */
  }
}

export function useLogoutPorInatividade() {
  useEffect(() => {
    if (backendMode !== 'real') return
    marcar()
    let ultimaGravacao = 0
    const onAtividade = () => {
      // grava no máximo a cada 15s (vale entre abas do mesmo aparelho)
      if (agora() - ultimaGravacao > 15_000) {
        ultimaGravacao = agora()
        marcar()
      }
    }
    const verificar = () => {
      if (agora() - lerUltima() > LIMITE_MS) {
        try {
          sessionStorage.setItem(CHAVE_AVISO_INATIVIDADE, '1')
          localStorage.removeItem(CHAVE)
        } catch {
          /* ignora */
        }
        sairDaConta()
      }
    }
    const eventos = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'wheel'] as const
    eventos.forEach((e) => window.addEventListener(e, onAtividade, { passive: true }))
    // Ao voltar para o app (celular desbloqueado), confere na hora.
    const onVisivel = () => document.visibilityState === 'visible' && verificar()
    document.addEventListener('visibilitychange', onVisivel)
    const timer = window.setInterval(verificar, 30_000)
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, onAtividade))
      document.removeEventListener('visibilitychange', onVisivel)
      window.clearInterval(timer)
    }
  }, [])
}
