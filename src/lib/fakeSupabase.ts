// Backend local para o "modo de teste": guarda tudo no localStorage do navegador,
// sem precisar configurar o Supabase. Útil para experimentar o app antes de ligar
// o banco de dados de verdade — os dados aqui NÃO sincronizam entre dispositivos,
// e não há autenticação real (o modo de teste não pede login).
import { CIRCULOS_PADRAO } from './circulosPadrao'

type Row = Record<string, any>

const KEY = 'retiro-vendas:dados-teste'

const TABELAS_VAZIAS = {
  circulos: [],
  fornecedores: [],
  produtos: [],
  vendedores: [],
  participantes: [],
  equipes: [],
  encontreiros: [],
  periodos: [],
  vendas: [],
  pagamentos: [],
} as Record<string, Row[]>

function loadStore(): Record<string, Row[]> {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...TABELAS_VAZIAS, ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return { ...TABELAS_VAZIAS }
}

const store = loadStore()

function persist() {
  localStorage.setItem(KEY, JSON.stringify(store))
}

// crypto.randomUUID só existe em contextos seguros (https, ou http://localhost).
// Acessar o app por um IP de rede local (ex: celular na mesma Wi-Fi) usa http
// simples, então precisamos de um gerador que funcione em qualquer origem.
function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID()
    } catch {
      /* cai no fallback abaixo */
    }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

if (store.circulos.length === 0) {
  store.circulos = CIRCULOS_PADRAO.map((c) => ({
    id: uuid(),
    created_at: new Date().toISOString(),
    ...c,
  }))
  persist()
}

if (store.periodos.length === 0) {
  store.periodos = [
    { nome: 'Sábado - Almoço', ordem: 1 },
    { nome: 'Sábado - Jantar', ordem: 2 },
    { nome: 'Domingo - Almoço', ordem: 3 },
  ].map((p) => ({ id: uuid(), created_at: new Date().toISOString(), ...p }))
  persist()
}

// Relação usada para simular os joins do tipo `.select('*, fornecedores(*)')`:
// nome da relação (como aparece no select) -> coluna de chave estrangeira na
// própria linha e a tabela de onde puxar o registro relacionado.
// Espelha os valores padrão (DEFAULT) das colunas de permissão da tabela
// vendedores no Postgres real, já que o backend fake não aplica defaults de
// schema sozinho.
const DEFAULTS_VENDEDOR = {
  is_admin: false,
  pode_cadastrar_produto: false,
  pode_cadastrar_participante: false,
  pode_cadastrar_encontreiro: false,
  pode_registrar_venda: true,
  pode_ver_relatorios: false,
}

const JOIN_MAP: Record<string, { fk: string; store: string }> = {
  fornecedores: { fk: 'fornecedor_id', store: 'fornecedores' },
  circulos: { fk: 'circulo_id', store: 'circulos' },
  equipes: { fk: 'equipe_id', store: 'equipes' },
  produtos: { fk: 'produto_id', store: 'produtos' },
  periodos: { fk: 'periodo_id', store: 'periodos' },
  vendedores: { fk: 'vendedor_id', store: 'vendedores' },
  participantes: { fk: 'encontrista_id', store: 'participantes' },
  encontreiros: { fk: 'encontreiro_id', store: 'encontreiros' },
}

class Query {
  private table: string
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private payload: any
  private filters: { col: string; val: any }[] = []
  private orderCol?: string
  private orderAsc = true
  private selectStr?: string
  private wantSingle = false
  private wantSelectAfterMutation = false
  private limitN?: number

  constructor(table: string) {
    this.table = table
  }

  select(cols?: string) {
    this.selectStr = cols
    if (this.op !== 'select') this.wantSelectAfterMutation = true
    return this
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderCol = col
    this.orderAsc = opts?.ascending ?? true
    return this
  }
  eq(col: string, val: any) {
    this.filters.push({ col, val })
    return this
  }
  in(col: string, vals: any[]) {
    this.filters.push({ col, val: vals })
    return this
  }
  limit(n: number) {
    this.limitN = n
    return this
  }
  single() {
    this.wantSingle = true
    return this
  }
  insert(payload: any) {
    this.op = 'insert'
    this.payload = payload
    return this
  }
  update(payload: any) {
    this.op = 'update'
    this.payload = payload
    return this
  }
  delete() {
    this.op = 'delete'
    return this
  }

  private matchesFilters(row: Row): boolean {
    return this.filters.every(({ col, val }) => {
      if (Array.isArray(val)) return val.includes(row[col])
      return row[col] === val
    })
  }

  private attachJoins(rows: Row[]): Row[] {
    if (!this.selectStr) return rows
    const relations = Object.keys(JOIN_MAP).filter((name) => this.selectStr!.includes(name))
    if (relations.length === 0) return rows
    return rows.map((r) => {
      const copy = { ...r }
      for (const name of relations) {
        const { fk, store: storeKey } = JOIN_MAP[name]
        copy[name] = store[storeKey].find((x) => x.id === r[fk]) ?? null
      }
      return copy
    })
  }

  private baseRows(): Row[] {
    if (this.table === 'produtos_estoque') {
      return store.produtos.map((p) => {
        const vendido = store.vendas
          .filter((v) => v.produto_id === p.id)
          .reduce((sum, v) => sum + v.quantidade, 0)
        return {
          ...p,
          quantidade_vendida: vendido,
          estoque_atual: p.estoque_inicial - vendido,
        }
      })
    }
    return [...(store[this.table] ?? [])]
  }

  private execute(): { data: any; error: null } {
    const table = store[this.table]

    if (this.op === 'select') {
      let rows = this.baseRows().filter((r) => this.matchesFilters(r))
      if (this.orderCol) {
        rows.sort((a, b) => {
          const av = a[this.orderCol!]
          const bv = b[this.orderCol!]
          const cmp = av < bv ? -1 : av > bv ? 1 : 0
          return this.orderAsc ? cmp : -cmp
        })
      }
      if (this.limitN !== undefined) rows = rows.slice(0, this.limitN)
      rows = this.attachJoins(rows)
      if (this.wantSingle) return { data: rows[0] ?? null, error: null }
      return { data: rows, error: null }
    }

    if (this.op === 'insert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload]
      const created = items.map((item) => ({
        id: uuid(),
        created_at: new Date().toISOString(),
        ...(this.table === 'vendedores' ? DEFAULTS_VENDEDOR : null),
        ...item,
      }))
      table.push(...created)
      persist()
      if (this.wantSelectAfterMutation) {
        const data = this.wantSingle ? created[0] : created
        return { data, error: null }
      }
      return { data: null, error: null }
    }

    if (this.op === 'update') {
      const idx = table.findIndex((r) => this.matchesFilters(r))
      if (idx >= 0) table[idx] = { ...table[idx], ...this.payload }
      persist()
      return { data: null, error: null }
    }

    if (this.op === 'delete') {
      const idx = table.findIndex((r) => this.matchesFilters(r))
      if (idx >= 0) table.splice(idx, 1)
      persist()
      return { data: null, error: null }
    }

    return { data: null, error: null }
  }

  then(resolve: (v: any) => any, reject?: (e: any) => any) {
    try {
      const result = this.execute()
      return Promise.resolve(result).then(resolve, reject)
    } catch (e) {
      return Promise.resolve({ data: null, error: { message: String(e) } }).then(resolve, reject)
    }
  }
}

export const fakeSupabase = {
  from(table: string) {
    return new Query(table)
  },
  functions: {
    // No modo de teste local não há Edge Functions (isso depende do Supabase
    // de verdade) — então "criar login" avisa que só funciona no app publicado.
    async invoke() {
      return { data: null, error: { message: 'Disponível apenas no app conectado ao Supabase.' } }
    },
  },
}

export function limparDadosTeste() {
  localStorage.removeItem(KEY)
}
