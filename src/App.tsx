import { Suspense, useEffect, useState } from 'react'
import { lazyComRetry } from './lib/lazyComRetry'
import { ErroTela } from './components/ErroTela'
import { backendMode, supabaseConfigured } from './lib/supabase'
import { SetupNotice } from './components/SetupNotice'
import { TestModeBanner } from './components/TestModeBanner'
import { ToastProvider } from './components/Toast'
import { AuthGate } from './components/AuthGate'
import { CompletarCadastroPage } from './components/CompletarCadastroPage'
import { DataProvider } from './context/DataProvider'
import { TopBar, BottomNav, SideNav, type Tab } from './components/Nav'
import { RegistrarVendaSheet } from './components/RegistrarVendaSheet'
import { useVendedorAtual } from './hooks/useVendedorAtual'
import { usePermissoes } from './hooks/usePermissoes'
import { useLogoutPorInatividade } from './hooks/useLogoutPorInatividade'
import { ResumoPage } from './pages/ResumoPage'
import type { AbaRelatorio } from './pages/RelatoriosPage'

// Telas menos usadas carregam só quando abertas (abre o app mais rápido).
const ProdutosPage = lazyComRetry(() => import('./pages/ProdutosPage').then((m) => ({ default: m.ProdutosPage })))
const VendedoresPage = lazyComRetry(() => import('./pages/VendedoresPage').then((m) => ({ default: m.VendedoresPage })))
const ParticipantesPage = lazyComRetry(() => import('./pages/ParticipantesPage').then((m) => ({ default: m.ParticipantesPage })))
const EncontreirosPage = lazyComRetry(() => import('./pages/EncontreirosPage').then((m) => ({ default: m.EncontreirosPage })))
const RelatoriosPage = lazyComRetry(() => import('./pages/RelatoriosPage').then((m) => ({ default: m.RelatoriosPage })))
const ComandasPage = lazyComRetry(() => import('./pages/ComandasPage').then((m) => ({ default: m.ComandasPage })))
const UsuariosPage = lazyComRetry(() => import('./pages/UsuariosPage').then((m) => ({ default: m.UsuariosPage })))

function AppShell({ userId }: { userId: string | null }) {
  const [tab, setTab] = useState<Tab>('resumo')
  // Aba que o Relatório abre (atalhos do Resumo levam direto a vendas/estoque).
  const [abaRelatorio, setAbaRelatorio] = useState<AbaRelatorio>('estoque')
  const [visitaRelatorio, setVisitaRelatorio] = useState(0)
  const [vendaOpen, setVendaOpen] = useState(false)
  const vendedorAtual = useVendedorAtual(userId)
  const permissoes = usePermissoes()
  useLogoutPorInatividade()
  const podeVender = permissoes.podeRegistrarVenda

  // Atalho de PDV no computador: F2 abre o registro de venda.
  useEffect(() => {
    if (!podeVender) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault()
        setVendaOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [podeVender])
  const abrirVenda = podeVender ? () => setVendaOpen(true) : undefined

  // Primeiro acesso: o telefone pode ficar em branco no cadastro feito pelo
  // admin, mas a própria pessoa precisa informá-lo antes de usar o app.
  if (backendMode === 'real' && vendedorAtual && !vendedorAtual.telefone?.trim()) {
    return <CompletarCadastroPage nome={vendedorAtual.nome} />
  }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[var(--page)]">
        {backendMode === 'test' && <TestModeBanner />}
        <div className="md:flex">
          <SideNav active={tab} onChange={setTab} permissoes={permissoes} onVender={abrirVenda} />
          <div className="min-w-0 flex-1">
            <TopBar permissoes={permissoes} />
            <main className="mx-auto w-full max-w-[1400px] pb-[calc(env(safe-area-inset-bottom)+6.5rem)] md:pb-10">
              <ErroTela key={tab}>
              <Suspense
                fallback={
                  <div className="flex items-center justify-center gap-2 py-16 text-sm text-stone-400">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-sand-300 border-t-brand-600" />
                    Carregando...
                  </div>
                }
              >
              {tab === 'resumo' && (
                <ResumoPage
                  abrirRelatorio={
                    permissoes.podeVerRelatorios
                      ? (aba) => {
                          setAbaRelatorio(aba)
                          setVisitaRelatorio((n) => n + 1)
                          setTab('relatorios')
                          window.scrollTo({ top: 0 })
                        }
                      : undefined
                  }
                />
              )}
              {tab === 'comandas' && <ComandasPage />}
              {tab === 'produtos' && <ProdutosPage />}
              {tab === 'vendedores' && <VendedoresPage />}
              {tab === 'participantes' && <ParticipantesPage />}
              {tab === 'encontreiros' && <EncontreirosPage />}
              {tab === 'relatorios' && permissoes.podeVerRelatorios && (
                <RelatoriosPage key={visitaRelatorio} abaInicial={abaRelatorio} />
              )}
              {tab === 'usuarios' && permissoes.isAdmin && <UsuariosPage />}
              </Suspense>
              </ErroTela>
            </main>
          </div>
          <BottomNav active={tab} onChange={setTab} permissoes={permissoes} onVender={abrirVenda} />
        </div>

        {permissoes.podeRegistrarVenda && (
          <>
            <RegistrarVendaSheet
              open={vendaOpen}
              onClose={() => setVendaOpen(false)}
              vendedorAtualId={vendedorAtual?.id}
            />
          </>
        )}
      </div>
    </ToastProvider>
  )
}

function App() {
  if (!supabaseConfigured) {
    return <SetupNotice />
  }

  return (
    <AuthGate>
      {({ userId }) => (
        <DataProvider>
          <AppShell userId={userId} />
        </DataProvider>
      )}
    </AuthGate>
  )
}

export default App
