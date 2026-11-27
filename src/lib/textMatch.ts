const DIACRITICS_REGEX = new RegExp('[̀-ͯ]', 'g')

export function normalizeKey(value: string): string {
  return value.normalize('NFD').replace(DIACRITICS_REGEX, '').toLowerCase().trim()
}

export function encontrarPorNome<T extends { nome: string }>(nomeRaw: string, itens: T[]): T | undefined {
  const key = normalizeKey(nomeRaw)
  if (!key) return undefined
  return itens.find((i) => normalizeKey(i.nome) === key) ?? itens.find((i) => key.includes(normalizeKey(i.nome)))
}

/** Busca que ignora acentos, cedilha, maiúsculas e espaços extras ("agua" acha "Água", "terco" acha "Terço"). */
export function contemBusca(texto: string | null | undefined, busca: string): boolean {
  const q = normalizeKey(busca).replace(/\s+/g, ' ')
  if (!q) return true
  return normalizeKey(texto ?? '').replace(/\s+/g, ' ').includes(q)
}
