import { useState } from 'react'
import type * as XLSXType from 'xlsx'
import { Sheet } from './Sheet'
import { UploadCloud, FileSpreadsheet, Download } from 'lucide-react'
import type { VendedorInput } from '../hooks/useVendedores'
import { formatTelefone } from '../lib/formatTelefone'

interface ImportVendedoresSheetProps {
  open: boolean
  onClose: () => void
  onImport: (inputs: VendedorInput[]) => Promise<{ ok: boolean; count: number }>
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

export function ImportVendedoresSheet({ open, onClose, onImport }: ImportVendedoresSheetProps) {
  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<RawRow[]>([])
  const [colNome, setColNome] = useState('')
  const [colTelefone, setColTelefone] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null)

  function reset() {
    setFileName('')
    setHeaders([])
    setRows([])
    setColNome('')
    setColTelefone('')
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
    setColNome(guessColumn(detectedHeaders, ['nome']))
    setColTelefone(guessColumn(detectedHeaders, ['telefone', 'contato', 'fone', 'celular']))
  }

  async function downloadTemplate() {
    const XLSX: typeof XLSXType = await import('xlsx')
    const ws = XLSX.utils.aoa_to_sheet([
      ['Nome Completo', 'Telefone'],
      ['Carlos Eduardo', '(11) 91234-5678'],
      ['Maria Silva', '(11) 99876-5432'],
    ])
    ws['!cols'] = [{ wch: 28 }, { wch: 20 }]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Vendedores')
    XLSX.writeFile(wb, 'modelo-vendedores.xlsx')
  }

  async function handleConfirmImport() {
    if (!colNome) return
    setImporting(true)

    const inputs: VendedorInput[] = []
    let skipped = 0

    for (const row of rows) {
      const nome = normalizeText(row[colNome])
      if (!nome) {
        skipped++
        continue
      }
      const telefoneBruto = colTelefone ? normalizeText(row[colTelefone]) : null
      const telefone = telefoneBruto ? formatTelefone(telefoneBruto) : null
      inputs.push({ nome, telefone })
    }

    const res = await onImport(inputs)
    setImporting(false)
    setResult({ imported: res.ok ? res.count : 0, skipped })
    if (res.ok) {
      setHeaders([])
      setRows([])
    }
  }

  const preview = rows.slice(0, 5)
  const canImport = headers.length > 0 && !!colNome

  return (
    <Sheet open={open} title="Importar planilha de vendedores" onClose={handleClose}>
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
            <p className="font-medium">{result.imported} vendedor(es) importado(s) com sucesso.</p>
            {result.skipped > 0 && (
              <p className="mt-1 text-emerald-700">
                {result.skipped} linha(s) ignorada(s) por não ter nome preenchido.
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
                <div className="grid grid-cols-2 gap-3">
                  <ColumnSelect label="Nome" value={colNome} onChange={setColNome} headers={headers} required />
                  <ColumnSelect
                    label="Telefone"
                    value={colTelefone}
                    onChange={setColTelefone}
                    headers={headers}
                  />
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-stone-400">
                    Pré-visualização ({rows.length} linha(s) no total)
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-sand-200">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-sand-100 bg-sand-50 text-left text-stone-500">
                          <th className="px-3 py-2">Nome</th>
                          <th className="px-3 py-2">Telefone</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.map((row, i) => (
                          <tr key={i} className="border-b border-sand-50 last:border-0">
                            <td className="px-3 py-2 text-stone-700">{normalizeText(row[colNome])}</td>
                            <td className="px-3 py-2 text-stone-500">
                              {colTelefone ? normalizeText(row[colTelefone]) : '—'}
                            </td>
                          </tr>
                        ))}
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
                  {importing ? 'Importando...' : `Importar ${rows.length} vendedor(es)`}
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
