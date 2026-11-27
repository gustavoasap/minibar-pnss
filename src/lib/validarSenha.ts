// Regra de senha: mínimo 6 caracteres, com ao menos 1 letra maiúscula,
// 1 minúscula, 1 número e 1 caractere especial.
export const DICA_SENHA =
  'Mínimo 6 caracteres, com letra maiúscula, minúscula, número e caractere especial.'

export function validarSenha(senha: string): string | null {
  if (senha.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (!/[a-z]/.test(senha)) return 'A senha precisa ter pelo menos uma letra minúscula.'
  if (!/[A-Z]/.test(senha)) return 'A senha precisa ter pelo menos uma letra maiúscula.'
  if (!/[0-9]/.test(senha)) return 'A senha precisa ter pelo menos um número.'
  if (!/[^A-Za-z0-9]/.test(senha)) return 'A senha precisa ter pelo menos um caractere especial (ex: ! @ # $).'
  return null
}
