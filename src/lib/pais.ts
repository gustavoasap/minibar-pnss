import { normalizeKey } from './textMatch'

// Pais e visitantes: venda sem identificar a pessoa, usando o cadastro
// genérico "Pais e visitantes (venda avulsa)" da equipe "Pais".
export const NOME_PAIS_AVULSO = 'Pais e visitantes (venda avulsa)'
export const ehEquipePais = (nome?: string | null) => normalizeKey(nome ?? '').startsWith('pais')
// Qualquer cadastro com "avulsa/avulso" no nome é o genérico (mesmo se renomeado).
export const ehPaisAvulso = (nome?: string | null) => /avuls[ao]/.test(normalizeKey(nome ?? ''))
