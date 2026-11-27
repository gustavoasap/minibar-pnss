import type * as XLSXType from 'xlsx'

// Exporta linhas para Excel (.xlsx). A biblioteca só carrega quando usada.
export async function exportarExcel(nomeArquivo: string, aba: string, linhas: Record<string, unknown>[]) {
  const XLSX: typeof XLSXType = await import('xlsx')
  const ws = XLSX.utils.json_to_sheet(linhas)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, aba)
  XLSX.writeFile(wb, nomeArquivo)
}

export interface ColunaPdf {
  titulo: string
  /** alinhar à direita (números e valores) */
  direita?: boolean
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

// Gera um PDF pelo próprio navegador: abre uma página de impressão já
// formatada e chama "Imprimir". Na janela, escolha "Salvar como PDF".
// Não precisa de biblioteca extra (o app continua leve).
export function exportarPdf(opcoes: {
  titulo: string
  subtitulo?: string
  colunas: ColunaPdf[]
  linhas: (string | number)[][]
  totais?: (string | number)[]
}) {
  const { titulo, subtitulo, colunas, linhas, totais } = opcoes
  const agora = new Date().toLocaleString('pt-BR')
  const cab = colunas.map((c) => `<th class="${c.direita ? 'r' : ''}">${esc(c.titulo)}</th>`).join('')
  const corpo = linhas
    .map((l) => `<tr>${l.map((v, i) => `<td class="${colunas[i]?.direita ? 'r' : ''}">${esc(v)}</td>`).join('')}</tr>`)
    .join('')
  const rodape = totais
    ? `<tfoot><tr>${totais.map((v, i) => `<td class="${colunas[i]?.direita ? 'r' : ''}">${esc(v)}</td>`).join('')}</tr></tfoot>`
    : ''
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1c1917; margin: 0; padding: 16px; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #5a3617; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { font-size: 18px; margin: 0; }
  .sub { font-size: 11px; color: #57534e; margin-top: 2px; }
  .marca { font-size: 11px; color: #78716c; text-align: right; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; background: #f1efeb; color: #292524; font-weight: 600; padding: 6px 8px; border-bottom: 1px solid #d3cdc3; }
  td { padding: 5px 8px; border-bottom: 1px solid #ebe7e0; }
  .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  tfoot td { font-weight: 700; background: #f1efeb; border-top: 1px solid #d3cdc3; }
  tr { break-inside: avoid; }
  .acoes { margin-bottom: 12px; }
  .acoes button { font: inherit; font-size: 13px; padding: 8px 14px; border-radius: 8px; border: 0; background: #5a3617; color: #fff; }
  @media print { .acoes { display: none; } body { padding: 0; } }
</style></head><body>
<div class="acoes"><button onclick="window.print()">Salvar como PDF / Imprimir</button></div>
<header><div><h1>${esc(titulo)}</h1>${subtitulo ? `<div class="sub">${esc(subtitulo)}</div>` : ''}</div>
<div class="marca">Minibar · EJC PNSS Itabira — O Importante é a Rosa!<br>Gerado em ${esc(agora)}</div></header>
<table><thead><tr>${cab}</tr></thead><tbody>${corpo}</tbody>${rodape}</table>
<script>setTimeout(function(){ window.print() }, 300)</script>
</body></html>`
  const janela = window.open('', '_blank')
  if (!janela) {
    // Bloqueador de pop-up: baixa o HTML para abrir e imprimir.
    const blob = new Blob([html], { type: 'text/html' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${titulo.replace(/\s+/g, '-').toLowerCase()}.html`
    a.click()
    return
  }
  janela.document.open()
  janela.document.write(html)
  janela.document.close()
}
