import { normalizeKey } from './textMatch'

// Equipe "Pais" (pais dos encontristas): venda sem identificar a pessoa,
// usando o cadastro genérico "Pais (venda avulsa)".
export const NOME_PAIS_AVULSO = 'Pais (venda avulsa)'
export const ehEquipePais = (nome?: string | null) => normalizeKey(nome ?? '') === 'pais'
export const ehPaisAvulso = (nome?: string | null) => normalizeKey(nome ?? '') === normalizeKey(NOME_PAIS_AVULSO)
