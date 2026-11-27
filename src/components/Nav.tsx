import { useMemo, useState } from 'react'
import {
  LayoutDashboard,
  Receipt,
  Package,
  UserCog,
  Users,
  HardHat,
  BarChart3,
  LogOut,
  ShieldCheck,
  ShoppingCart,
  MoreHorizontal,
  ChevronRight,
  X,
} from 'lucide-react'
import { backendMode, sairDaConta, sairDoModoTeste } from '../lib/supabase'
import type { Permissoes } from '../hooks/usePermissoes'

export type Tab = 'resumo' | 'comandas' | 'produtos' | 'vendedores' | 'participantes' | 'encontreiros' | 'relatorios' | 'usuarios'

type Item = { id: Tab; label: string; icon: typeof Package }
type Grupo = { titulo: string; itens: Item[] }

interface NavProps {
  active: Tab
  onChange: (tab: Tab) => void
  permissoes: Permissoes
  /** Abre o registro de venda (só aparece para quem pode vender). */
  onVender?: () => void
}

// Mesmas telas e permissões de antes, agora agrupadas por assunto.
function useGrupos(permissoes: Permissoes): Grupo[] {
  return useMemo(() => {
    const gestao: Item[] = []
    if (permissoes.podeVerRelatorios) gestao.push({ id: 'relatorios', label: 'Relatórios', icon: BarChart3 })
    if (permissoes.isAdmin) gestao.push({ id: 'usuarios', label: 'Usuários', icon: ShieldCheck })
    const grupos: Grupo[] = [
      {
        titulo: 'Operação',
        itens: [
          { id: 'resumo', label: 'Resumo', icon: LayoutDashboard },
          { id: 'comandas', label: 'Comandas', icon: Receipt },
        ],
      },
      {
        titulo: 'Cadastros',
        itens: [
          { id: 'produtos', label: 'Produtos', icon: Package },
          { id: 'participantes', label: 'Encontristas', icon: Users },
          { id: 'encontreiros', label: 'Servos', icon: HardHat },
          { id: 'vendedores', label: 'Vendedores', icon: UserCog },
        ],
      },
    ]
    if (gestao.length) grupos.push({ titulo: 'Gestão', itens: gestao })
    return grupos
  }, [permissoes.podeVerRelatorios, permissoes.isAdmin])
}

function sair() {
  return backendMode === 'real' ? sairDaConta() : sairDoModoTeste()
}

function Logo({ compacto = false }: { compacto?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sand-200 bg-white">
        <img src="/logo-rosa.png" alt="" className="h-7 w-7 object-contain" />
      </span>
      <div className="min-w-0 leading-tight">
        <p className="truncate font-display text-base font-medium uppercase tracking-wide text-brand-800">Minibar</p>
        {!compacto && <p className="truncate text-xs text-stone-500">EJC PNSS · Itabira</p>}
      </div>
    </div>
  )
}

function iniciais(nome?: string | null) {
  if (!nome) return '?'
  const p = nome.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

export function TopBar({ permissoes }: { permissoes?: Permissoes }) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-sand-200 bg-white/90 px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.625rem)] backdrop-blur md:hidden">
      <Logo />
      <div className="flex items-center gap-1.5">
        {permissoes?.vendedor?.nome && (
          <span
            title={permissoes.vendedor.nome}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-sand-100 text-xs font-semibold text-stone-600"
          >
            {iniciais(permissoes.vendedor.nome)}
          </span>
        )}
        <button
          onClick={sair}
          title="Sair"
          aria-label="Sair"
          className="rounded-lg p-2 text-stone-400 transition hover:bg-sand-100 hover:text-rose-600"
        >
          <LogOut className="h-4.5 w-4.5" />
        </button>
      </div>
    </header>
  )
}

function BotaoAba({ item, ativo, onClick }: { item: Item; ativo: boolean; onClick: () => void }) {
  const Icon = item.icon
  return (
    <button
      onClick={onClick}
      aria-current={ativo ? 'page' : undefined}
      className="flex min-w-0 flex-1 flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-medium"
    >
      <Icon className={`h-5 w-5 transition ${ativo ? 'text-brand-700' : 'text-stone-400'}`} strokeWidth={ativo ? 2.3 : 1.9} />
      <span className={`max-w-full truncate ${ativo ? 'text-brand-800' : 'text-stone-500'}`}>{item.label}</span>
    </button>
  )
}

// Celular: 4 atalhos + botão central de venda; o resto fica em "Mais".
export function BottomNav({ active, onChange, permissoes, onVender }: NavProps) {
  const grupos = useGrupos(permissoes)
  const todos = grupos.flatMap((g) => g.itens)
  const principais = ['resumo', 'comandas', 'produtos'] as Tab[]
  const fixos = principais.map((id) => todos.find((t) => t.id === id)!).filter(Boolean)
  const extras = todos.filter((t) => !principais.includes(t.id))
  const [maisAberto, setMaisAberto] = useState(false)
  const maisAtivo = extras.some((t) => t.id === active)

  function ir(id: Tab) {
    onChange(id)
    setMaisAberto(false)
  }

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-sand-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-lg items-end px-1">
          <BotaoAba item={fixos[0]} ativo={active === fixos[0].id} onClick={() => ir(fixos[0].id)} />
          <BotaoAba item={fixos[1]} ativo={active === fixos[1].id} onClick={() => ir(fixos[1].id)} />
          {onVender && (
            <div className="flex flex-1 justify-center">
              <button
                onClick={onVender}
                aria-label="Registrar venda"
                className="-mt-7 flex h-[68px] w-[68px] flex-col items-center justify-center rounded-[22px] bg-brand-700 text-white shadow-warm-lg ring-4 ring-white transition active:scale-95"
              >
                <ShoppingCart className="h-6 w-6" />
                <span className="mt-0.5 text-[11px] font-semibold">Vender</span>
              </button>
            </div>
          )}
          <BotaoAba item={fixos[2]} ativo={active === fixos[2].id} onClick={() => ir(fixos[2].id)} />
          <BotaoAba
            item={{ id: 'resumo', label: 'Mais', icon: MoreHorizontal }}
            ativo={maisAtivo || maisAberto}
            onClick={() => setMaisAberto(true)}
          />
        </div>
      </nav>

      {maisAberto && (
        <div className="fixed inset-0 z-40 flex items-end md:hidden" role="dialog" aria-modal="true" aria-label="Mais opções">
          <div className="anim-fade absolute inset-0 bg-stone-950/40" onClick={() => setMaisAberto(false)} />
          <div className="anim-up relative w-full rounded-t-2xl bg-white pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-warm-lg">
            <div className="flex items-center justify-between border-b border-sand-200 px-4 py-3">
              <p className="text-base font-semibold text-stone-900">Mais opções</p>
              <button onClick={() => setMaisAberto(false)} aria-label="Fechar" className="rounded-lg p-2 text-stone-400 hover:bg-sand-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="px-2 py-2">
              {extras.map((t) => {
                const Icon = t.icon
                const ativo = active === t.id
                return (
                  <li key={t.id}>
                    <button
                      onClick={() => ir(t.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-[15px] font-medium transition ${
                        ativo ? 'bg-brand-50 text-brand-800' : 'text-stone-700 active:bg-sand-100'
                      }`}
                    >
                      <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${ativo ? 'bg-white text-brand-700' : 'bg-sand-100 text-stone-500'}`}>
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="flex-1">{t.label}</span>
                      <ChevronRight className="h-4 w-4 text-stone-300" />
                    </button>
                  </li>
                )
              })}
              <li className="mt-1 border-t border-sand-200 pt-1">
                <button
                  onClick={sair}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-[15px] font-medium text-rose-600 active:bg-rose-50"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50">
                    <LogOut className="h-4.5 w-4.5" />
                  </span>
                  Sair
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  )
}

// Computador: barra lateral fixa, ação de venda em destaque e grupos.
export function SideNav({ active, onChange, permissoes, onVender }: NavProps) {
  const grupos = useGrupos(permissoes)
  const nome = permissoes.vendedor?.nome
  return (
    <aside className="hidden w-64 shrink-0 border-r border-sand-200 bg-white md:sticky md:top-0 md:flex md:h-dvh md:flex-col">
      <div className="px-4 pb-3 pt-5">
        <Logo />
      </div>

      {onVender && (
        <div className="px-3 pb-2">
          <button
            onClick={onVender}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-brand-700 px-3.5 py-2.5 text-sm font-semibold text-white shadow-warm-sm transition hover:bg-brand-800 active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Registrar venda
            </span>
            <kbd className="rounded-md bg-white/15 px-1.5 py-0.5 font-sans text-[10px] font-medium text-white/80">F2</kbd>
          </button>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-2">
        {grupos.map((g) => (
          <div key={g.titulo} className="mb-4">
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{g.titulo}</p>
            <div className="flex flex-col gap-0.5">
              {g.itens.map((tab) => {
                const Icon = tab.icon
                const isActive = active === tab.id
                return (
                  <button
                    key={tab.id}
                    onClick={() => onChange(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                      isActive ? 'bg-brand-50 text-brand-800' : 'text-stone-600 hover:bg-sand-100 hover:text-stone-900'
                    }`}
                  >
                    {isActive && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand-600" />}
                    <Icon className={`h-4 w-4 ${isActive ? 'text-brand-600' : 'text-stone-400 group-hover:text-stone-600'}`} />
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-2.5 border-t border-sand-200 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sand-100 text-xs font-semibold text-stone-600">
          {iniciais(nome ?? (backendMode === 'test' ? 'Modo teste' : null))}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-medium text-stone-800">{nome ?? (backendMode === 'test' ? 'Modo de teste' : 'Usuário')}</p>
          <p className="truncate text-xs text-stone-500">{permissoes.isAdmin ? 'Administrador' : 'Vendedor'}</p>
        </div>
        <button
          onClick={sair}
          title="Sair"
          aria-label="Sair"
          className="rounded-lg p-2 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </aside>
  )
}
