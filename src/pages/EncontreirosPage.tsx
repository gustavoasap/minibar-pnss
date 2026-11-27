import { useMemo, useState } from 'react'
import { ehPaisAvulso } from '../lib/pais'
import { contemBusca } from '../lib/textMatch'
import { useDuplicados } from '../hooks/useDuplicados'
import { AvisoDuplicados } from '../components/AvisoDuplicados'
import { HardHat, Plus, Pencil, Trash2, Search, Phone, FileSpreadsheet, Receipt, AlertTriangle } from 'lucide-react'
import { useEncontreiros, type EncontreiroInput } from '../hooks/useEncontreiros'
import { useEquipes } from '../hooks/useEquipes'
import { usePermissoes } from '../hooks/usePermissoes'
import { formatTelefone } from '../lib/formatTelefone'
import { Sheet } from '../components/Sheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { CreatableSelect } from '../components/CreatableSelect'
import { ImportEncontreirosSheet } from '../components/ImportEncontreirosSheet'
import { ComandaSheet } from '../components/ComandaSheet'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { Encontreiro } from '../types'

const emptyForm: EncontreiroInput = { nome_completo: '', telefone: '', equipe_id: null }

export function EncontreirosPage() {
  const dup = useDuplicados()
  const { data: encontreiros, loading, create, update, remove, createMany } = useEncontreiros()
  const { data: equipes, create: createEquipe, remove: removeEquipe } = useEquipes()
  const { podeCadastrarEncontreiro } = usePermissoes()
  const toast = useToast()

  const [sheetOpen, setSheetOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<Encontreiro | null>(null)
  const [form, setForm] = useState<EncontreiroInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [filtroEquipe, setFiltroEquipe] = useState('')
  const [toDelete, setToDelete] = useState<Encontreiro | null>(null)
  const [comandaDe, setComandaDe] = useState<Encontreiro | null>(null)
  const [equipeExcluir, setEquipeExcluir] = useState<{ id: string; nome: string } | null>(null)

  // Avisos: equipes sem nenhum servo e servos com cadastro incompleto.
  const contagemPorEquipe = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of encontreiros) if (e.equipe_id) m.set(e.equipe_id, (m.get(e.equipe_id) ?? 0) + 1)
    return m
  }, [encontreiros])
  const equipesVazias = equipes.filter((eq) => !contagemPorEquipe.get(eq.id))
  // O cadastro genérico dos pais não tem telefone de propósito: não conta como incompleto.
  const incompletos = encontreiros.filter((e) => !ehPaisAvulso(e.nome_completo) && (!e.telefone?.trim() || !e.equipe_id)).length

  async function confirmarExcluirEquipe() {
    if (!equipeExcluir) return
    const ok = await removeEquipe(equipeExcluir.id)
    if (ok) {
      toast.success(`Equipe "${equipeExcluir.nome}" excluída.`)
      if (filtroEquipe === equipeExcluir.id) setFiltroEquipe('')
    } else {
      toast.error('Não foi possível excluir a equipe.')
    }
    setEquipeExcluir(null)
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return encontreiros.filter((e) => {
      if (filtroEquipe && e.equipe_id !== filtroEquipe) return false
      if (q && !contemBusca(e.nome_completo, q)) return false
      return true
    })
  }, [encontreiros, search, filtroEquipe])

  function openNew() {
    setEditing(null)
    setForm(emptyForm)
    setSheetOpen(true)
  }

  function openEdit(e: Encontreiro) {
    setEditing(e)
    setForm({ nome_completo: e.nome_completo, telefone: e.telefone ?? '', equipe_id: e.equipe_id })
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
      equipe_id: form.equipe_id,
    }
    const ok = editing ? await update(editing.id, payload) : await create(payload)
    setSaving(false)
    if (ok) {
      toast.success(editing ? 'Servo atualizado.' : 'Servo cadastrado.')
      setSheetOpen(false)
    } else {
      toast.error('Não foi possível salvar. Tente novamente.')
    }
  }

  async function handleDelete() {
    if (!toDelete) return
    await remove(toDelete.id)
    toast.success('Servo excluído.')
    setToDelete(null)
  }

  return (
    <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <PageHeader
        icon={HardHat}
        title="Servos"
        subtitle={`${encontreiros.length} cadastrados`}
        actions={
          podeCadastrarEncontreiro && (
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

      <AvisoDuplicados grupos={dup.grupos} filtro="servo" />

      {(equipesVazias.length > 0 || incompletos > 0) && (
        <div className="mb-4 flex flex-col gap-2">
          {equipesVazias.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <b>{equipesVazias.length === 1 ? 'Equipe sem nenhum servo:' : `${equipesVazias.length} equipes sem nenhum servo:`}</b>{' '}
                {equipesVazias.map((e) => e.nome).join(', ')}
              </span>
            </div>
          )}
          {incompletos > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <b>{incompletos} servo{incompletos > 1 ? 's' : ''} com cadastro incompleto</b> (sem telefone e/ou sem equipe). Veja a marcação na lista.
              </span>
            </div>
          )}
        </div>
      )}

      {equipes.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setFiltroEquipe('')}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              filtroEquipe === '' ? 'bg-brand-800 text-white shadow-warm-sm' : 'bg-white text-stone-600 shadow-warm-sm hover:bg-sand-50'
            }`}
          >
            Todas
          </button>
          {equipes.map((eq) => (
            <button
              key={eq.id}
              onClick={() => setFiltroEquipe(eq.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filtroEquipe === eq.id ? 'bg-brand-800 text-white shadow-warm-sm' : 'bg-white text-stone-600 shadow-warm-sm hover:bg-sand-50'
              }`}
            >
              {eq.nome}
              <span className={`ml-1 ${filtroEquipe === eq.id ? 'text-white/70' : 'text-stone-400'}`}>{contagemPorEquipe.get(eq.id) ?? 0}</span>
            </button>
          ))}
          {podeCadastrarEncontreiro && filtroEquipe && (
            <button
              onClick={() => {
                const eq = equipes.find((x) => x.id === filtroEquipe)
                if (eq) setEquipeExcluir({ id: eq.id, nome: eq.nome })
              }}
              className="ml-1 flex items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir equipe
            </button>
          )}
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-stone-400">Carregando...</p>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-white/50 py-14 text-center">
          <HardHat className="mb-2 h-8 w-8 text-stone-300" />
          <p className="text-sm text-stone-400">
            {encontreiros.length === 0 ? 'Nenhum servo cadastrado ainda.' : 'Nada encontrado.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-warm-sm">
          <ul className="divide-y divide-sand-50">
            {filtered.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 px-4 py-3 transition hover:bg-sand-50/60">
                <div className="min-w-0">
                  <p className="truncate font-medium text-stone-900">{e.nome_completo}</p>
{dup.duplicado('servo', e.id) && (
                      <p className="mt-0.5 flex flex-wrap gap-1">
                        <span
                          title={dup.ocorrenciasDe('servo', e.id, e.nome_completo).map((o) => `${o.tipo === 'servo' ? 'Servo' : 'Encontrista'} · ${o.grupo}`).join('\n')}
                          className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 text-[11px] font-semibold text-orange-800 ring-1 ring-orange-200"
                        >
                          Nome duplicado · também em{' '}
                          {dup
                            .ocorrenciasDe('servo', e.id, e.nome_completo)
                            .map((o) => `${o.tipo === 'servo' ? 'Servos' : 'Encontristas'} (${o.grupo})`)
                            .join(', ')}
                        </span>
                      </p>
                    )}
                    {!ehPaisAvulso(e.nome_completo) && (!e.telefone?.trim() || !e.equipe_id) && (
                    <p className="mt-0.5 flex flex-wrap gap-1">
                      {!e.telefone?.trim() && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                          <AlertTriangle className="h-3 w-3" /> Sem telefone
                        </span>
                      )}
                      {!e.equipe_id && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                          <AlertTriangle className="h-3 w-3" /> Sem equipe
                        </span>
                      )}
                    </p>
                  )}
                  <div className="flex items-center gap-2 text-xs text-stone-400">
                    {e.telefone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {e.telefone}
                      </span>
                    )}
                    {e.equipes && <span>{e.equipes.nome}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    onClick={() => setComandaDe(e)}
                    className="rounded-lg p-2 text-stone-400 hover:bg-brand-50 hover:text-brand-700"
                    title="Ver comanda"
                  >
                    <Receipt className="h-4 w-4" />
                  </button>
                  {podeCadastrarEncontreiro && (
                    <>
                      <button
                        onClick={() => openEdit(e)}
                        className="rounded-lg p-2 text-stone-400 hover:bg-sand-100 hover:text-stone-600"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setToDelete(e)}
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
        title={editing ? 'Editar servo' : 'Novo servo'}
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
              placeholder="Ex: João Pedro"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">
              Telefone <span className="font-normal text-stone-400">(opcional)</span>
            </label>
            <input
              value={form.telefone ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, telefone: formatTelefone(e.target.value) }))}
              inputMode="numeric"
              placeholder="(00) 00000-0000"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <CreatableSelect
            label="Equipe"
            value={form.equipe_id ?? ''}
            onChange={(id) => setForm((f) => ({ ...f, equipe_id: id }))}
            options={equipes}
            onCreate={createEquipe}
            placeholder="Selecione a equipe"
            newLabel="+ Cadastrar nova equipe"
          />
        </div>
      </Sheet>

      <ImportEncontreirosSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        equipes={equipes}
        onCreateEquipe={createEquipe}
        onImport={createMany}
      />

      <ComandaSheet
        open={!!comandaDe}
        onClose={() => setComandaDe(null)}
        tipo="encontreiro"
        nome={comandaDe?.nome_completo ?? ''}
        encontreiroId={comandaDe?.id}
      />

      <ConfirmDialog
        open={!!equipeExcluir}
        title="Excluir equipe?"
        description={
          equipeExcluir
            ? `A equipe "${equipeExcluir.nome}" será excluída. ${
                contagemPorEquipe.get(equipeExcluir.id)
                  ? `Os ${contagemPorEquipe.get(equipeExcluir.id)} servo(s) dela continuam cadastrados, mas ficam sem equipe.`
                  : 'Ela não tem servos.'
              }`
            : ''
        }
        confirmLabel="Excluir equipe"
        onConfirm={confirmarExcluirEquipe}
        onCancel={() => setEquipeExcluir(null)}
      />

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir servo?"
        description={`"${toDelete?.nome_completo}" será removido do cadastro.`}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
