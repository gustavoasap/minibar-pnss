import { useMemo } from 'react'
import { useData } from '../context/DataProvider'

export interface OcorrenciaPessoa {
  tipo: 'encontrista' | 'servo'
  id: string
  nome: string
  grupo: string
  cor?: string
}

export interface GrupoDuplicado {
  chave: string
  nome: string
  ocorrencias: OcorrenciaPessoa[]
}

// Nome comparável: sem acentos, sem diferença de maiúsculas e espaços extras.
export function normalizarNome(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .trim()
}

// Pessoas com o mesmo nome completo cadastradas mais de uma vez — entre
// encontristas, entre servos, ou uma pessoa nos dois cadastros.
export function useDuplicados() {
  const { participantes, encontreiros } = useData()
  return useMemo(() => {
    const mapa = new Map<string, OcorrenciaPessoa[]>()
    const add = (o: OcorrenciaPessoa) => {
      const chave = normalizarNome(o.nome)
      if (!chave) return
      const lista = mapa.get(chave) ?? []
      lista.push(o)
      mapa.set(chave, lista)
    }
    for (const p of participantes)
      add({ tipo: 'encontrista', id: p.id, nome: p.nome_completo, grupo: p.circulos?.nome ? `Círculo ${p.circulos.nome}` : 'Sem círculo', cor: p.circulos?.cor })
    for (const e of encontreiros) add({ tipo: 'servo', id: e.id, nome: e.nome_completo, grupo: e.equipes?.nome ? `Equipe ${e.equipes.nome}` : 'Sem equipe' })

    const grupos: GrupoDuplicado[] = []
    const ids = new Set<string>()
    for (const [chave, lista] of mapa) {
      if (lista.length < 2) continue
      grupos.push({ chave, nome: lista[0].nome, ocorrencias: lista })
      for (const o of lista) ids.add(`${o.tipo}:${o.id}`)
    }
    grupos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    const duplicado = (tipo: 'encontrista' | 'servo', id: string) => ids.has(`${tipo}:${id}`)
    const ocorrenciasDe = (tipo: 'encontrista' | 'servo', id: string, nome: string) =>
      (mapa.get(normalizarNome(nome)) ?? []).filter((o) => !(o.tipo === tipo && o.id === id))
    return { grupos, duplicado, ocorrenciasDe }
  }, [participantes, encontreiros])
}
