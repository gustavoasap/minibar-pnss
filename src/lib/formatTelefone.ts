// Formata telefone no padrão (XX) XXXXX-XXXX conforme a pessoa digita,
// mesmo que ela só digite números.
export function formatTelefone(value: string): string {
  const digitos = value.replace(/\D/g, '').slice(0, 11)
  const tamanho = digitos.length

  if (tamanho === 0) return ''
  if (tamanho <= 2) return `(${digitos}`
  if (tamanho <= 7) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`
}
