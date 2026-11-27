import { ShieldCheck, ShieldOff, Users2 } from 'lucide-react'
import { useVendedores } from '../hooks/useVendedores'
import { usePermissoes } from '../hooks/usePermissoes'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { Vendedor } from '../types'

const PERMISSOES: { chave: keyof Vendedor; label: string }[] = [
  { chave: 'pode_registrar_venda', label: 'Registrar venda' },
  { chave: 'pode_cadastrar_produto', label: 'Cadastrar produto' },
  { chave: 'pode_cadastrar_participante', label: 'Cadastrar encontrista' },
  { chave: 'pode_cadastrar_encontreiro', label: 'Cadastrar servo' },
  { chave: 'pode_ver_relatorios', label: 'Ver relatórios' },
]

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
        checked ? 'bg-brand-700' : 'bg-sand-200'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </button>
  )
}

export function UsuariosPage() {
  const { data: vendedores, loading, setPermissoes } = useVendedores()
  const { vendedor: eu } = usePermissoes()
  const toast = useToast()

  async function alternar(v: Vendedor, chave: keyof Vendedor, valor: boolean) {
    const ok = await setPermissoes(v.id, { [chave]: valor })
    if (ok) toast.success('Permissão atualizada.')
    else toast.error('Não foi possível salvar. Tente novamente.')
  }

  async function alternarAdmin(v: Vendedor, valor: boolean) {
    if (v.id === eu?.id) {
      toast.error('Você não pode remover sua própria permissão de administrador.')
      return
    }
    const ok = await setPermissoes(v.id, { is_admin: valor })
    if (ok) toast.success('Permissão atualizada.')
    else toast.error('Não foi possível salvar. Tente novamente.')
  }

  return (
    <div className="w-full px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <PageHeader icon={Users2} title="Usuários" subtitle="Permissões de cada vendedor cadastrado" />

      {loading ? (
        <p className="py-10 text-center text-sm text-stone-400">Carregando...</p>
      ) : (
        <div className="flex flex-col gap-3">
          {vendedores.map((v) => (
            <div key={v.id} className="rounded-2xl border border-sand-200 bg-white p-4 shadow-warm-sm transition hover:shadow-warm">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white shadow-warm-sm">
                    {v.nome.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-stone-900">{v.nome}</p>
                    <p className="truncate text-xs text-stone-400">{v.email ?? 'Sem login ainda'}</p>
                  </div>
                </div>
                <button
                  onClick={() => alternarAdmin(v, !v.is_admin)}
                  disabled={v.id === eu?.id}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-warm-sm transition ${
                    v.is_admin
                      ? 'bg-brand-800 text-white'
                      : 'bg-sand-100 text-stone-500 hover:bg-sand-200'
                  } ${v.id === eu?.id ? 'opacity-60' : ''}`}
                >
                  {v.is_admin ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
                  {v.is_admin ? 'Administrador' : 'Tornar admin'}
                </button>
              </div>

              <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${v.is_admin ? 'opacity-50' : ''}`}>
                {PERMISSOES.map((p) => (
                  <label key={String(p.chave)} className="flex items-center justify-between gap-2 rounded-xl bg-sand-50 px-3 py-2 transition hover:bg-sand-100">
                    <span className="text-sm text-stone-700">{p.label}</span>
                    <Toggle
                      checked={v.is_admin || Boolean(v[p.chave])}
                      disabled={v.is_admin}
                      onChange={(valor) => alternar(v, p.chave, valor)}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
          {vendedores.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-white/50 py-14 text-center">
              <Users2 className="mb-2 h-8 w-8 text-stone-300" />
              <p className="text-sm text-stone-400">Nenhum vendedor cadastrado ainda.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
