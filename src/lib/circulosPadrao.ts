// Lista fixa dos círculos (mini-equipes) usados no retiro.
// Mantida em um único lugar porque schema.sql, o backend de teste e o hook
// useCirculos precisam concordar sobre nomes e cores.
export const CIRCULOS_PADRAO = [
  { nome: 'Amarelo', cor: '#eab308' },
  { nome: 'Azul', cor: '#3b82f6' },
  { nome: 'Verde', cor: '#22c55e' },
  { nome: 'Roxo', cor: '#8b5cf6' },
  { nome: 'Rosa', cor: '#ec4899' },
  { nome: 'Laranja', cor: '#f97316' },
  { nome: 'Vermelho', cor: '#ef4444' },
]
