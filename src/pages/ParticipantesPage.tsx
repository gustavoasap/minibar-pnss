import { useMemo, useState } from 'react'
import { contemBusca } from '../lib/textMatch'
import { useDuplicados } from '../hooks/useDuplicados'
import { AvisoDuplicados } from '../components/AvisoDuplicados'
import { Users, Plus, Pencil, Trash2, Search, Phone, FileSpreadsheet, Receipt, AlertTriangle } from 'lucide-react'
import { useParticipantes, type ParticipanteInput } from '../hooks/useParticipantes'
import { useCirculos } from '../hooks/useCirculos'
import { usePermissoes } from '../hooks/usePermissoes'
import { formatTelefone } from '../lib/formatTelefone'
import { Sheet } from '../components/Sheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { CirculoPicker, CirculoDot } from '../components/CirculoPicker'
import { ImportParticipantesSheet } from '../components/ImportParticipantesSheet'
import { ComandaSheet } from '../components/ComandaSheet'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { Participante } from '../types'

const emptyForm: ParticipanteInput = { nome_completo: '', telefone: '', circulo_id: null }

export function ParticipantesPage() {
  const dup = useDuplicados()
  const { data: participantes, loading, create, update, remove, createMany } = useParticipantes()
  const { data: circulos } = useCirculos()
  const { podeCadastrarParticipante } = usePermissoes()
  const toast = useToast()

  const [sheetOpen, setSheetOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<Participante | null>(null)
  const [form, setForm] = useState<ParticipanteInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [filtroCirculo, setFiltroCirculo] = useState<string>('')
  const [toDelete, setToDelete] = useState<Participante | null>(null)
  const [comandaDe, setComandaDe] = useState<Participante | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return participantes.filter((p) => {
      if (filtroCirculo && p.circulo_id !== filtroCirculo) return false
      if (q && !contemBusca(p.nome_completo, q)) return false
      return true
    })
  }, [participantes, search, filtroCirculo])

  function openNew() {
    setEditing(null)
    setForm(emptyForm)
    setSheetOpen(true)
  }

  function openEdit(p: Participante) {
    setEditing(p)
    setForm({ nome_completo: p.nome_completo, telefone: p.telefone ?? '', circulo_id: p.circulo_id })
    setSheetOpen(true)
  }

  async function handleSubmit() {
    if (!form.nome_completo.trim()) {
      toast.error('Informe o nome completo.')
      return
    }
    setSaving(true)
    const payload = {
      nome_completo: form.nome_completo.trim(),
      telefone: form.telefone?.trim() || null,
      circulo_id: form.circulo_id,
    }
    const ok = editing ? await update(editing.id, payload) : await create(payload)
    setSaving(false)
    if (ok) {
      toast.success(editing ? 'Encontrista atualizado.' : 'Encontrista cadastrado.')
      setSheetOpen(false)
    } else {
      toast.error('Não foi possível salvar. Tente novamente.')
    }
  }

  async function handleDelete() {
    if (!toDelete) return
    await remove(toDelete.id)
    toast.success('Encontrista excluído.')
    setToDelete(null)
  }

  return (
    <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <PageHeader
        icon={Users}
        title="Encontristas"
        subtitle={`${participantes.length} cadastrados`}
        actions={
          podeCadastrarParticipante && (
            <>
              <button
                onClick={() => setImportOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-700 shadow-warm-sm transition hover:shadow-warm"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span className="hidden sm:inline">Importar</span>
              </button>
              <button
                onClick={openNew}
                className="flex items-center gap-1.5 rounded-xl bg-brand-700 hover:bg-brand-800 px-3.5 py-2.5 text-sm font-medium text-white shadow-warm-sm transition hover:shadow-warm"
              >
                <Plus className="h-4 w-4" />
                Novo
              </button>
            </>
          )
        }
      />

      <div className="mb-3 relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome..."
          className="w-full rounded-xl border border-sand-200 bg-white py-2.5 pl-9 pr-3 text-sm shadow-warm-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
      </div>

      <AvisoDuplicados grupos={dup.grupos} filtro="encontrista" />

      {participantes.some((p) => !p.telefone?.trim() || !p.circulo_id) && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <b>
              {participantes.filter((p) => !p.telefone?.trim() || !p.circulo_id).length} encontrista(s) com cadastro incompleto
            </b>{' '}
            (sem telefone e/ou sem círculo). Veja a marcação na lista.
          </span>
        </div>
      )}

      {circulos.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <button
            onClick={() => setFiltroCirculo('')}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              filtroCirculo === '' ? 'bg-brand-800 text-white shadow-warm-sm' : 'bg-white text-stone-600 shadow-warm-sm hover:bg-sand-50'
            }`}
          >
            Todos
          </button>
          {circulos.map((c) => (
            <button
              key={c.id}
              onClick={() => setFiltroCirculo(c.id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filtroCirculo === c.id ? 'bg-brand-800 text-white shadow-warm-sm' : 'bg-white text-stone-600 shadow-warm-sm hover:bg-sand-50'
              }`}
            >
              <CirculoDot cor={c.cor} size={8} />
              {c.nome}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-stone-400">Carregando...</p>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-white/50 py-14 text-center">
          <Users className="mb-2 h-8 w-8 text-stone-300" />
          <p className="text-sm text-stone-400">
            {participantes.length === 0 ? 'Nenhum encontrista cadastrado ainda.' : 'Nada encontrado.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-warm-sm">
          <ul className="divide-y divide-sand-50">
            {filtered.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-3 transition hover:bg-sand-50/60">
                <div className="flex min-w-0 items-center gap-3">
                  {p.circulos ? (
                    <CirculoDot cor={p.circulos.cor} size={12} />
                  ) : (
                    <span className="h-3 w-3 shrink-0 rounded-full bg-sand-200" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-stone-900">{p.nome_completo}</p>
{dup.duplicado('encontrista', p.id) && (
                      <p className="mt-0.5 flex flex-wrap gap-1">
                        <span
                          title={dup.ocorrenciasDe('encontrista', p.id, p.nome_completo).map((o) => `${o.tipo === 'servo' ? 'Servo' : 'Encontrista'} · ${o.grupo}`).join('\n')}
                          className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 text-[11px] font-semibold text-orange-800 ring-1 ring-orange-200"
                        >
                          Nome duplicado · também em{' '}
                          {dup
                            .ocorrenciasDe('encontrista', p.id, p.nome_completo)
                            .map((o) => `${o.tipo === 'servo' ? 'Servos' : 'Encontristas'} (${o.grupo})`)
                            .join(', ')}
                        </span>
                      </p>
                    )}
                    {(!p.telefone?.trim() || !p.circulo_id) && (
                      <p className="mt-0.5 flex flex-wrap gap-1">
                        {!p.telefone?.trim() && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                            <AlertTriangle className="h-3 w-3" /> Sem telefone
                          </span>
                        )}
                        {!p.circulo_id && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                            <AlertTriangle className="h-3 w-3" /> Sem círculo
                          </span>
                        )}
                      </p>
                    )}
                    <div className="flex items-center gap-2 text-xs text-stone-400">
                      {p.telefone && (
                        <span className="flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          {p.telefone}
                        </span>
                      )}
                      {p.circulos && <span>{p.circulos.nome}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    onClick={() => setComandaDe(p)}
                    className="rounded-lg p-2 text-stone-400 hover:bg-brand-50 hover:text-brand-700"
                    title="Ver comanda"
                  >
                    <Receipt className="h-4 w-4" />
                  </button>
                  {podeCadastrarParticipante && (
                    <>
                      <button
                        onClick={() => openEdit(p)}
                        className="rounded-lg p-2 text-stone-400 hover:bg-sand-100 hover:text-stone-600"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setToDelete(p)}
                        className="rounded-lg p-2 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Sheet
        open={sheetOpen}
        title={editing ? 'Editar encontrista' : 'Novo encontrista'}
        onClose={() => setSheetOpen(false)}
        footer={
          <div className="flex gap-2">
            <button
              onClick={() => setSheetOpen(false)}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-stone-600 hover:bg-sand-100"
            >
              Cancelar
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="flex-1 rounded-xl bg-brand-700 hover:bg-brand-800 px-4 py-2.5 text-sm font-medium text-white shadow-warm-sm transition hover:shadow-warm disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">Nome completo</label>
            <input
              autoFocus
              value={form.nome_completo}
              onChange={(e) => setForm((f) => ({ ...f, nome_completo: e.target.value }))}
              placeholder="Ex: Ana Beatriz Souza"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">
              Telefone de contato <span className="font-normal text-stone-400">(opcional)</span>
            </label>
            <input
              value={form.telefone ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, telefone: formatTelefone(e.target.value) }))}
              inputMode="numeric"
              placeholder="(00) 00000-0000"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <CirculoPicker
            value={form.circulo_id ?? ''}
            onChange={(id) => setForm((f) => ({ ...f, circulo_id: id }))}
            circulos={circulos}
          />
        </div>
      </Sheet>

      <ImportParticipantesSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        circulos={circulos}
        onImport={createMany}
      />

      <ComandaSheet
        open={!!comandaDe}
        onClose={() => setComandaDe(null)}
        tipo="encontrista"
        nome={comandaDe?.nome_completo ?? ''}
        encontristaId={comandaDe?.id}
      />

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir encontrista?"
        description={`"${toDelete?.nome_completo}" será removido do cadastro.`}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
