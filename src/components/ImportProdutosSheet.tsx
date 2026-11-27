import { useState } from 'react'
import type * as XLSXType from 'xlsx'
import { Sheet } from './Sheet'
import { UploadCloud, FileSpreadsheet, Download } from 'lucide-react'
import { encontrarPorNome } from '../lib/textMatch'
import { parseInteiroBR, parseNumeroBR } from '../lib/parseNumeroBR'
import { cnpjValido, formatarCnpj } from '../lib/cnpj'
import type { Fornecedor } from '../types'
import type { ProdutoInput } from '../hooks/useProdutos'

interface ImportProdutosSheetProps {
  open: boolean
  onClose: () => void
  fornecedores: Fornecedor[]
  onCreateFornecedor: (nome: string, cnpj: string | null) => Promise<Fornecedor | null>
  onImport: (inputs: ProdutoInput[]) => Promise<{ ok: boolean; count: number }>
}

type RawRow = Record<string, unknown>

function guessColumn(headers: string[], candidates: string[]): string {
  const normalized = headers.map((h) => ({ raw: h, norm: h.toLowerCase().trim() }))
  for (const candidate of candidates) {
    const found = normalized.find((h) => h.norm.includes(candidate))
    if (found) return found.raw
  }
  return ''
}

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function ImportProdutosSheet({
  open,
  onClose,
  fornecedores,
  onCreateFornecedor,
  onImport,
}: ImportProdutosSheetProps) {
  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<RawRow[]>([])
  const [colFornecedor, setColFornecedor] = useState('')
  const [colCnpj, setColCnpj] = useState('')
  const [colProduto, setColProduto] = useState('')
  const [colEstoque, setColEstoque] = useState('')
  const [colCusto, setColCusto] = useState('')
  const [colVenda, setColVenda] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<{
    imported: number
    skipped: number
    novosFornecedores: string[]
    semCnpj: string[]
  } | null>(null)

  function reset() {
    setFileName('')
    setHeaders([])
    setRows([])
    setColFornecedor('')
    setColCnpj('')
    setColProduto('')
    setColEstoque('')
    setColCusto('')
    setColVenda('')
    setResult(null)
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleFile(file: File) {
    setFileName(file.name)
    setResult(null)
    const XLSX: typeof XLSXType = await import('xlsx')
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array' })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const json = XLSX.utils.sheet_to_json<RawRow>(sheet, { defval: '' })
    if (json.length === 0) {
      setHeaders([])
      setRows([])
      return
    }
    const detectedHeaders = Object.keys(json[0])
    setHeaders(detectedHeaders)
    setRows(json)
    setColCnpj(guessColumn(detectedHeaders, ['cnpj']))
    setColFornecedor(guessColumn(detectedHeaders, ['fornecedor', 'razao']))
    setColProduto(guessColumn(detectedHeaders, ['produto', 'item', 'mercadoria', 'descricao', 'nome']))
    setColEstoque(guessColumn(detectedHeaders, ['estoque', 'quantidade', 'qtd']))
    setColCusto(guessColumn(detectedHeaders, ['custo', 'compra']))
    setColVenda(guessColumn(detectedHeaders, ['venda']))
  }

  async function downloadTemplate() {
    const XLSX: typeof XLSXType = await import('xlsx')
    const ws = XLSX.utils.aoa_to_sheet([
      ['Fornecedor', 'CNPJ Fornecedor', 'Produto', 'Estoque Inicial', 'Valor de Custo', 'Valor de Venda'],
      ['Ateliê da Dona Marta', '11.222.333/0001-81', 'Chaveiro de madeira', 50, 8, 15],
      ['Ateliê da Dona Marta', '11.222.333/0001-81', 'Pulseira de miçangas', 30, 5, 12],
    ])
    ws['!cols'] = [{ wch: 24 }, { wch: 20 }, { wch: 26 }, { wch: 14 }, { wch: 14 }, { wch: 14 }]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Produtos')
    XLSX.writeFile(wb, 'modelo-produtos.xlsx')
  }

  async function handleConfirmImport() {
    if (!colProduto || !colFornecedor) return
    setImporting(true)

    const conhecidos = [...fornecedores]
    const novosFornecedores = new Set<string>()
    const semCnpj = new Set<string>()
    const inputs: ProdutoInput[] = []
    let skipped = 0

    for (const row of rows) {
      const nomeProduto = normalizeText(row[colProduto])
      const nomeFornecedor = normalizeText(row[colFornecedor])
      if (!nomeProduto || !nomeFornecedor) {
        skipped++
        continue
      }

      let fornecedor = encontrarPorNome(nomeFornecedor, conhecidos)
      if (!fornecedor) {
        // CNPJ é opcional. Em branco: cadastra sem CNPJ. Preenchido mas
        // inválido: cadastra sem CNPJ e avisa no resultado da importação.
        const cnpjBruto = colCnpj ? String(row[colCnpj] ?? '').trim() : ''
        const cnpjOk = cnpjBruto !== '' && cnpjValido(cnpjBruto)
        if (cnpjBruto !== '' && !cnpjOk) semCnpj.add(nomeFornecedor)
        const created = await onCreateFornecedor(nomeFornecedor, cnpjOk ? formatarCnpj(cnpjBruto) : null)
        if (created) {
          fornecedor = created
          conhecidos.push(created)
          novosFornecedores.add(nomeFornecedor)
        }
      }
      if (!fornecedor) {
        skipped++
        continue
      }

      inputs.push({
        fornecedor_id: fornecedor.id,
        controla_estoque: true,
        nome: nomeProduto,
        estoque_inicial: colEstoque ? parseInteiroBR(row[colEstoque]) : 0,
        valor_compra: colCusto ? parseNumeroBR(row[colCusto]) : 0,
        valor_venda: colVenda ? parseNumeroBR(row[colVenda]) : 0,
      })
    }

    const res = await onImport(inputs)
    setImporting(false)
    setResult({
      imported: res.ok ? res.count : 0,
      skipped,
      novosFornecedores: [...novosFornecedores],
      semCnpj: [...semCnpj],
    })
    if (res.ok) {
      setHeaders([])
      setRows([])
    }
  }

  const preview = rows.slice(0, 5)
  const canImport = headers.length > 0 && !!colProduto && !!colFornecedor

  return (
    <Sheet open={open} title="Importar planilha de produtos" onClose={handleClose}>
      <div className="flex flex-col gap-4">
        <button
          onClick={downloadTemplate}
          className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 px-3 py-2.5 text-sm font-medium text-stone-600 hover:border-brand-300 hover:text-brand-600"
        >
          <Download className="h-4 w-4" />
          Baixar planilha modelo (.xlsx)
        </button>

        {result ? (
          <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
            <p className="font-medium">{result.imported} produto(s) importado(s) com sucesso.</p>
            {result.skipped > 0 && (
              <p className="mt-1 text-emerald-700">
                {result.skipped} linha(s) ignorada(s) por faltar produto ou fornecedor.
              </p>
            )}
            {result.semCnpj.length > 0 && (
              <p className="mt-1 font-medium text-rose-700">
                CNPJ inválido ignorado (fornecedor cadastrado sem CNPJ): {result.semCnpj.join(', ')}
              </p>
            )}
            {result.novosFornecedores.length > 0 && (
              <p className="mt-1 text-emerald-700">
                Fornecedores novos cadastrados automaticamente: {result.novosFornecedores.join(', ')}
              </p>
            )}
            <button
              onClick={reset}
              className="mt-3 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 shadow-sm"
            >
              Importar outra planilha
            </button>
          </div>
        ) : (
          <>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-sand-200 bg-sand-50 px-4 py-8 text-center hover:border-brand-300">
              <UploadCloud className="h-7 w-7 text-stone-400" />
              <span className="text-sm font-medium text-stone-600">
                {fileName || 'Clique para escolher o arquivo .xlsx ou .csv'}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleFile(file)
                }}
              />
            </label>

            {headers.length > 0 && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <ColumnSelect
                    label="Fornecedor"
                    value={colFornecedor}
                    onChange={setColFornecedor}
                    headers={headers}
                    required
                  />
                  <ColumnSelect
                    label="CNPJ do fornecedor"
                    value={colCnpj}
                    onChange={setColCnpj}
                    headers={headers}
                  />
                  <ColumnSelect
                    label="Produto"
                    value={colProduto}
                    onChange={setColProduto}
                    headers={headers}
                    required
                  />
                  <ColumnSelect
                    label="Estoque inicial"
                    value={colEstoque}
                    onChange={setColEstoque}
                    headers={headers}
                  />
                  <ColumnSelect label="Valor de custo" value={colCusto} onChange={setColCusto} headers={headers} />
                  <ColumnSelect label="Valor de venda" value={colVenda} onChange={setColVenda} headers={headers} />
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-stone-400">
                    Pré-visualização ({rows.length} linha(s) no total)
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-sand-200">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-sand-100 bg-sand-50 text-left text-stone-500">
                          <th className="px-3 py-2">Fornecedor</th>
                          <th className="px-3 py-2">Produto</th>
                          <th className="px-3 py-2 text-right">Estoque</th>
                          <th className="px-3 py-2 text-right">Custo</th>
                          <th className="px-3 py-2 text-right">Venda</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.map((row, i) => {
                          const fornecedorNome = colFornecedor ? normalizeText(row[colFornecedor]) : ''
                          const existing = encontrarPorNome(fornecedorNome, fornecedores)
                          return (
                            <tr key={i} className="border-b border-sand-50 last:border-0">
                              <td className="px-3 py-2 text-stone-700">
                                {fornecedorNome || '—'}
                                {fornecedorNome && !existing && (
                                  <span className="ml-1 text-[10px] text-amber-600">(novo)</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-stone-700">
                                {colProduto ? normalizeText(row[colProduto]) : '—'}
                              </td>
                              <td className="px-3 py-2 text-right text-stone-500">
                                {colEstoque ? parseInteiroBR(row[colEstoque]) : '—'}
                              </td>
                              <td className="px-3 py-2 text-right text-stone-500">
                                {colCusto ? currency.format(parseNumeroBR(row[colCusto])) : '—'}
                              </td>
                              <td className="px-3 py-2 text-right text-stone-500">
                                {colVenda ? currency.format(parseNumeroBR(row[colVenda])) : '—'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <button
                  onClick={handleConfirmImport}
                  disabled={!canImport || importing}
                  className="flex items-center justify-center gap-2 rounded-xl bg-brand-700 hover:bg-brand-800 px-4 py-2.5 text-sm font-medium text-white shadow-warm-sm transition hover:shadow-warm disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  {importing ? 'Importando...' : `Importar ${rows.length} produto(s)`}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

function ColumnSelect({
  label,
  value,
  onChange,
  headers,
  required,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  headers: string[]
  required?: boolean
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-stone-600">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-sand-200 bg-white px-2.5 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
      >
        <option value="">Nenhuma</option>
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
    </div>
  )
}
