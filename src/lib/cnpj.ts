// Validação do CNPJ pelos dígitos verificadores (módulo 11).
// Aceita o formato numérico e o ALFANUMÉRICO (emitido a partir de julho/2026,
// IN RFB nº 2.229/2024): as 12 primeiras posições podem ter letras e números,
// as 2 últimas (DV) são sempre números; no cálculo, cada caractere vale seu
// código ASCII menos 48 (números continuam valendo 0-9, 'A' = 17, 'B' = 18...).
export function normalizarCnpj(valor: unknown): string {
  return String(valor ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, 14)
}

export function cnpjValido(valor: unknown): boolean {
  const c = normalizarCnpj(valor)
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false
  const calc = (base: string, pesos: number[]) => {
    const soma = base.split('').reduce((s, ch, i) => s + (ch.charCodeAt(0) - 48) * pesos[i], 0)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const p2 = [6, ...p1]
  const dv1 = calc(c.slice(0, 12), p1)
  const dv2 = calc(c.slice(0, 12) + dv1, p2)
  return c.endsWith(`${dv1}${dv2}`)
}

export function formatarCnpj(valor: unknown): string {
  const c = normalizarCnpj(valor)
  return c
    .replace(/^(\w{2})(\w)/, '$1.$2')
    .replace(/^(\w{2})\.(\w{3})(\w)/, '$1.$2.$3')
    .replace(/\.(\w{3})(\w)/, '.$1/$2')
    .replace(/(\w{4})(\w)/, '$1-$2')
}
