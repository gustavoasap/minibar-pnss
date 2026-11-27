import { useMemo, useState } from 'react'
import { contemBusca } from '../lib/textMatch'
import { UserCog, Plus, Pencil, Trash2, Search, Phone, FileSpreadsheet, ShieldCheck, MailPlus, KeyRound, Mail } from 'lucide-react'
import { useVendedores, type VendedorInput } from '../hooks/useVendedores'
import { usePermissoes } from '../hooks/usePermissoes'
import { formatTelefone } from '../lib/formatTelefone'
import { validarSenha, DICA_SENHA } from '../lib/validarSenha'
import { supabase, backendMode } from '../lib/supabase'
import { Sheet } from '../components/Sheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ImportVendedoresSheet } from '../components/ImportVendedoresSheet'
import { PageHeader } from '../components/PageHeader'
import { PasswordInput } from '../components/PasswordInput'
import { useToast } from '../components/Toast'
import type { Vendedor } from '../types'

const emptyForm: VendedorInput = { nome: '', telefone: '', email: '' }
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// A senha provisória é a mesma para todos os vendedores novos; guardamos só na
// aba aberta (sessionStorage) para o admin não precisar redigitar a cada cadastro.
const CHAVE_SENHA_PROVISORIA = 'retiro-vendas:senha-provisoria'
function lerSenhaProvisoria() {
  try {
    return sessionStorage.getItem(CHAVE_SENHA_PROVISORIA) ?? ''
  } catch {
    return ''
  }
}
function guardarSenhaProvisoria(valor: string) {
  try {
    sessionStorage.setItem(CHAVE_SENHA_PROVISORIA, valor)
  } catch {
    /* sem armazenamento: só não lembra */
  }
}

// Chama a Edge Function de administração (convites e senhas). Erros HTTP vêm
// no corpo da resposta, então lemos a mensagem de lá.
async function chamarFuncaoAdmin(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('pnss-convidar-vendedor', { body })
  if (!error && !data?.error) return { ok: true as const, data }
  let message = data?.error || 'Não foi possível concluir. Tente novamente.'
  try {
    const corpo = await error?.context?.json?.()
    if (corpo?.error) message = corpo.error
  } catch {
    /* mantém a mensagem padrão */
  }
  return { ok: false as const, message }
}

export function VendedoresPage() {
  const { data: vendedores, loading, create, update, remove, createMany, refresh } = useVendedores()
  const { isAdmin, vendedor: eu } = usePermissoes()
  const toast = useToast()

  const [resetando, setResetando] = useState<Vendedor | null>(null)
  const [alterandoSenha, setAlterandoSenha] = useState<Vendedor | null>(null)
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmaNovaSenha, setConfirmaNovaSenha] = useState('')
  const [senhaProvisoria, setSenhaProvisoria] = useState(lerSenhaProvisoria)
  const [processando, setProcessando] = useState(false)

  const [sheetOpen, setSheetOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<Vendedor | null>(null)
  const [form, setForm] = useState<VendedorInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [toDelete, setToDelete] = useState<Vendedor | null>(null)
  const [convidando, setConvidando] = useState<Vendedor | null>(null)
  const [emailConvite, setEmailConvite] = useState('')
  const [enviandoConvite, setEnviandoConvite] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return vendedores
    return vendedores.filter((v) => contemBusca(v.nome, q))
  }, [vendedores, search])

  function openNew() {
    setEditing(null)
    setForm(emptyForm)
    setSheetOpen(true)
  }

  function openEdit(v: Vendedor) {
    setEditing(v)
    setForm({ nome: v.nome, telefone: v.telefone ?? '', email: v.email ?? '' })
    setSheetOpen(true)
  }

  async function handleSubmit() {
    const nome = form.nome.trim()
    const telefone = form.telefone?.trim() ?? ''
    const email = (form.email ?? '').trim().toLowerCase()

    if (nome.length < 2) {
      toast.error('Informe o nome completo.')
      return
    }

    if (editing) {
      setSaving(true)
      const ok = await update(editing.id, { nome, telefone: telefone || null })
      setSaving(false)
      if (ok) {
        toast.success('Vendedor atualizado.')
        setSheetOpen(false)
      } else {
        toast.error('Não foi possível salvar. Tente novamente.')
      }
      return
    }

    // Cadastro novo: nome e e-mail obrigatórios (telefone é opcional — a própria
    // pessoa informa no primeiro acesso) e a senha provisória já cria o login.
    const digitos = telefone.replace(/\D/g, '')
    if (telefone && (digitos.length < 10 || digitos.length > 11)) {
      toast.error('Telefone inválido. Informe com DDD ou deixe em branco.')
      return
    }
    if (!EMAIL_REGEX.test(email)) {
      toast.error('Informe um e-mail válido.')
      return
    }
    const erroSenha = validarSenha(senhaProvisoria)
    if (erroSenha) {
      toast.error(`Senha provisória: ${erroSenha}`)
      return
    }

    setSaving(true)
    if (backendMode !== 'real') {
      const ok = await create({ nome, telefone: telefone || null, email })
      setSaving(false)
      if (ok) {
        toast.success('Vendedor cadastrado.')
        setSheetOpen(false)
      } else {
        toast.error('Não foi possível salvar. Tente novamente.')
      }
      return
    }

    const res = await chamarFuncaoAdmin({ acao: 'criar_login', nome, telefone, email, senhaProvisoria })
    setSaving(false)
    if (!res.ok) {
      toast.error(res.message)
      return
    }
    guardarSenhaProvisoria(senhaProvisoria)
    await refresh()
    toast.success('Vendedor cadastrado. Ele entra com o e-mail e a senha provisória e cria a própria senha no primeiro acesso.')
    setSheetOpen(false)
  }

  async function handleResetarSenha() {
    if (!resetando) return
    setProcessando(true)
    const res = await chamarFuncaoAdmin({ acao: 'resetar_senha', vendedorId: resetando.id })
    setProcessando(false)
    if (!res.ok) {
      toast.error(res.message)
      return
    }
    toast.success(`E-mail de redefinição enviado para ${res.data?.email ?? 'o usuário'}.`)
    setResetando(null)
  }

  async function handleAlterarSenha() {
    if (!alterandoSenha) return
    const erro = validarSenha(novaSenha)
    if (erro) {
      toast.error(erro)
      return
    }
    if (novaSenha !== confirmaNovaSenha) {
      toast.error('As senhas não conferem. Digite a confirmação de novo.')
      return
    }
    setProcessando(true)
    const res = await chamarFuncaoAdmin({ acao: 'alterar_senha', vendedorId: alterandoSenha.id, novaSenha })
    setProcessando(false)
    if (!res.ok) {
      toast.error(res.message)
      return
    }
    toast.success(`Senha de ${alterandoSenha.nome} alterada. Ela precisará criar uma nova no próximo acesso.`)
    fecharAlterarSenha()
  }

  function fecharAlterarSenha() {
    setAlterandoSenha(null)
    setNovaSenha('')
    setConfirmaNovaSenha('')
  }

  const podeMexerNaSenha = (v: Vendedor) =>
    isAdmin && !!v.auth_user_id && (!v.is_admin || v.id === eu?.id)

  async function handleDelete() {
    if (!toDelete) return
    await remove(toDelete.id)
    toast.success('Vendedor excluído.')
    setToDelete(null)
  }

  function openConvite(v: Vendedor) {
    setConvidando(v)
    setEmailConvite('')
  }

  async function handleConvidar() {
    if (!convidando) return
    const email = emailConvite.trim().toLowerCase()
    if (!EMAIL_REGEX.test(email)) {
      toast.error('Informe um e-mail válido.')
      return
    }
    const erroSenha = validarSenha(senhaProvisoria)
    if (erroSenha) {
      toast.error(`Senha provisória: ${erroSenha}`)
      return
    }
    setEnviandoConvite(true)
    const res = await chamarFuncaoAdmin({ acao: 'criar_login', vendedorId: convidando.id, email, senhaProvisoria })
    setEnviandoConvite(false)
    if (!res.ok) {
      toast.error(res.message)
      return
    }
    guardarSenhaProvisoria(senhaProvisoria)
    await refresh()
    toast.success(`Login criado para ${convidando.nome}. Ele entra com a senha provisória e cria a própria no primeiro acesso.`)
    setConvidando(null)
  }

  return (
    <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <PageHeader
        icon={UserCog}
        title="Vendedores"
        subtitle={`${vendedores.length} na equipe`}
        actions={
          isAdmin && (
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

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar vendedor..."
          className="w-full rounded-xl border border-sand-200 bg-white py-2.5 pl-9 pr-3 text-sm shadow-warm-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-stone-400">Carregando...</p>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-white/50 py-14 text-center">
          <UserCog className="mb-2 h-8 w-8 text-stone-300" />
          <p className="text-sm text-stone-400">
            {vendedores.length === 0 ? 'Nenhum vendedor cadastrado ainda.' : 'Nada encontrado.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-sand-200 bg-white p-4 shadow-warm-sm transition hover:shadow-warm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white shadow-warm-sm">
                  {v.nome.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium text-stone-900">{v.nome}</p>
                  <div className="flex items-center gap-2 text-xs text-stone-400">
                    {v.telefone && (
                      <span className="flex items-center gap-1 truncate">
                        <Phone className="h-3 w-3" />
                        {v.telefone}
                      </span>
                    )}
                    {v.auth_user_id ? (
                      <span className="flex items-center gap-1 text-emerald-600">
                        <ShieldCheck className="h-3 w-3" />
                        Login criado
                      </span>
                    ) : (
                      isAdmin && (
                        <button
                          onClick={() => openConvite(v)}
                          className="flex items-center gap-1 text-amber-600 hover:underline"
                        >
                          <MailPlus className="h-3 w-3" />
                          Criar login
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
              {isAdmin && (
                <div className="flex shrink-0 gap-1">
                  {podeMexerNaSenha(v) && (
                    <>
                      <button
                        onClick={() => setResetando(v)}
                        title="Resetar senha (envia e-mail)"
                        className="rounded-lg p-2 text-stone-400 hover:bg-sand-100 hover:text-stone-600"
                      >
                        <Mail className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setAlterandoSenha(v)}
                        title="Alterar senha"
                        className="rounded-lg p-2 text-stone-400 hover:bg-sand-100 hover:text-stone-600"
                      >
                        <KeyRound className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => openEdit(v)}
                    className="rounded-lg p-2 text-stone-400 hover:bg-sand-100 hover:text-stone-600"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setToDelete(v)}
                    className="rounded-lg p-2 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Sheet
        open={sheetOpen}
        title={editing ? 'Editar vendedor' : 'Novo vendedor'}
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
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              placeholder="Ex: Maria Silva"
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
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">E-mail</label>
            <input
              type="email"
              value={form.email ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              disabled={!!editing}
              placeholder="voce@email.com"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-sand-50 disabled:text-stone-400"
            />
          </div>
          {!editing && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700">Senha provisória</label>
              <PasswordInput value={senhaProvisoria} onChange={setSenhaProvisoria} autoComplete="off" />
              <p className="mt-1.5 text-xs text-stone-400">
                É a mesma para todos. No primeiro acesso a pessoa é obrigada a criar a própria senha e informar o
                telefone. {DICA_SENHA}
              </p>
            </div>
          )}
        </div>
      </Sheet>

      <ConfirmDialog
        open={!!resetando}
        title="Resetar senha?"
        description={`Enviaremos um e-mail para ${resetando?.nome ?? ''} criar uma nova senha.`}
        confirmLabel={processando ? 'Enviando...' : 'Enviar e-mail'}
        onConfirm={handleResetarSenha}
        onCancel={() => setResetando(null)}
      />

      <Sheet
        open={!!alterandoSenha}
        title={`Alterar senha de ${alterandoSenha?.nome ?? ''}`}
        onClose={fecharAlterarSenha}
        footer={
          <div className="flex gap-2">
            <button
              onClick={fecharAlterarSenha}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-stone-600 hover:bg-sand-100"
            >
              Cancelar
            </button>
            <button
              onClick={handleAlterarSenha}
              disabled={processando}
              className="flex-1 rounded-xl bg-brand-700 hover:bg-brand-800 px-4 py-2.5 text-sm font-medium text-white shadow-warm-sm transition hover:shadow-warm disabled:opacity-50"
            >
              {processando ? 'Salvando...' : 'Alterar senha'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-stone-600">
            A senha vale na hora, e a pessoa será obrigada a criar uma nova no próximo acesso.
          </p>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">Nova senha</label>
            <PasswordInput value={novaSenha} onChange={setNovaSenha} autoFocus autoComplete="new-password" />
            <p className="mt-1.5 text-xs text-stone-400">{DICA_SENHA}</p>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">Confirmar nova senha</label>
            <PasswordInput
              value={confirmaNovaSenha}
              onChange={setConfirmaNovaSenha}
              autoComplete="new-password"
              bloquearColar
              onKeyDown={(e) => e.key === 'Enter' && handleAlterarSenha()}
            />
            <p className="mt-1.5 text-xs text-stone-400">Digite a mesma senha de novo (não é possível colar).</p>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={!!convidando}
        title={`Criar login para ${convidando?.nome ?? ''}`}
        onClose={() => setConvidando(null)}
        footer={
          <div className="flex gap-2">
            <button
              onClick={() => setConvidando(null)}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-stone-600 hover:bg-sand-100"
            >
              Cancelar
            </button>
            <button
              onClick={handleConvidar}
              disabled={enviandoConvite}
              className="flex-1 rounded-xl bg-brand-700 hover:bg-brand-800 px-4 py-2.5 text-sm font-medium text-white shadow-warm-sm transition hover:shadow-warm disabled:opacity-50"
            >
              {enviandoConvite ? 'Criando...' : 'Criar login'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-stone-600">
            O login é criado agora, com a senha provisória. No primeiro acesso a pessoa é obrigada a criar a
            própria senha.
          </p>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">E-mail</label>
            <input
              autoFocus
              type="email"
              value={emailConvite}
              onChange={(e) => setEmailConvite(e.target.value)}
              placeholder="voce@email.com"
              className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-stone-700">Senha provisória</label>
            <PasswordInput value={senhaProvisoria} onChange={setSenhaProvisoria} autoComplete="off" />
            <p className="mt-1.5 text-xs text-stone-400">{DICA_SENHA}</p>
          </div>
        </div>
      </Sheet>

      <ImportVendedoresSheet open={importOpen} onClose={() => setImportOpen(false)} onImport={createMany} />

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir vendedor?"
        description={`"${toDelete?.nome}" será removido do cadastro.`}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
