// Interpreta números vindos de planilha, aceitando tanto "15.5" quanto o
// formato brasileiro "15,50" ou "1.234,56", além de símbolos como "R$".
export function parseNumeroBR(value: unknown): number {
  if (typeof value === 'number') return value
  if (value === null || value === undefined) return 0
  let s = String(value).trim()
  if (!s) return 0
  s = s.replace(/[^\d,.-]/g, '')
  if (!s) return 0

  const hasComma = s.includes(',')
  const hasDot = s.includes('.')
  if (hasComma && hasDot) {
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (hasComma) {
    s = s.replace(',', '.')
  }

  const n = parseFloat(s)
  return Number.isFinite(n) ? n : 0
}

export function parseInteiroBR(value: unknown): number {
  return Math.round(parseNumeroBR(value))
}
