import { useState } from 'react'
import { CHAVE_AVISO_INATIVIDADE, MINUTOS_INATIVIDADE } from '../hooks/useLogoutPorInatividade'
import { supabase } from '../lib/supabase'
import { formatTelefone } from '../lib/formatTelefone'
import { PasswordInput } from './PasswordInput'
import { validarSenha, DICA_SENHA } from '../lib/validarSenha'
import { KeyRound } from 'lucide-react'

const emptyLogin = { email: '', senha: '' }
const emptyCadastro = { nome: '', telefone: '', email: '', senha: '' }

export function AuthPage() {
  const [modo, setModo] = useState<'login' | 'cadastro'>('login')
  const [loginForm, setLoginForm] = useState(emptyLogin)
  const [cadastroForm, setCadastroForm] = useState(emptyCadastro)
  const [saving, setSaving] = useState(false)
  // Mensagem de "saiu por inatividade" (lida uma vez e apagada).
  const [error, setError] = useState<string | null>(() => {
    try {
      if (sessionStorage.getItem(CHAVE_AVISO_INATIVIDADE)) {
        sessionStorage.removeItem(CHAVE_AVISO_INATIVIDADE)
        return `Você foi desconectado após ${MINUTOS_INATIVIDADE} minutos sem uso. Entre novamente.`
      }
    } catch {
      /* ignora */
    }
    return null
  })
  const [confirmarEmail, setConfirmarEmail] = useState<string | null>(null)

  function trocarModo(novo: 'login' | 'cadastro') {
    setModo(novo)
    setError(null)
    setConfirmarEmail(null)
  }

  async function handleLogin() {
    setError(null)
    if (!loginForm.email.trim() || !loginForm.senha) {
      setError('Preencha e-mail e senha.')
      return
    }
    setSaving(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: loginForm.email.trim(),
      password: loginForm.senha,
    })
    setSaving(false)
    if (error) {
      const msg = String(error.message ?? '')
      setError(
        /confirm/i.test(msg)
          ? 'Confirme seu e-mail antes de entrar: abra o link que enviamos para sua caixa de entrada.'
          : /rate limit|too many|429/i.test(msg)
            ? 'Muitas tentativas de entrar ao mesmo tempo nesta rede. Aguarde 1 a 2 minutos e tente de novo.'
            : /load failed|failed to fetch|network|fetch/i.test(msg)
              ? 'Sem conexão com o servidor (internet instável). Verifique o Wi-Fi/dados e tente de novo.'
              : 'E-mail ou senha incorretos.',
      )
    }
  }

  async function handleCadastro() {
    setError(null)
    if (!cadastroForm.nome.trim()) {
      setError('Informe seu nome completo.')
      return
    }
    if (!cadastroForm.email.trim()) {
      setError('Informe um e-mail.')
      return
    }
    const erroSenha = validarSenha(cadastroForm.senha)
    if (erroSenha) {
      setError(erroSenha)
      return
    }

    setSaving(true)
    // O login é criado pela Edge Function (o cadastro público do Supabase fica
    // desligado neste projeto); depois entra direto com a senha escolhida.
    const email = cadastroForm.email.trim()
    const { data, error } = await supabase.functions.invoke('pnss-convidar-vendedor', {
      body: {
        acao: 'cadastro_publico',
        nome: cadastroForm.nome.trim(),
        telefone: cadastroForm.telefone.trim(),
        email,
        senha: cadastroForm.senha,
      },
    })
    if (error || data?.error) {
      let msg = data?.error as string | undefined
      if (!msg && error && 'context' in error) {
        try {
          msg = (await (error as { context: Response }).context.json())?.error
        } catch {
          /* ignora */
        }
      }
      setSaving(false)
      setError(msg || 'Não foi possível criar a conta. Verifique a internet e tente de novo.')
      return
    }
    const { error: erroLogin } = await supabase.auth.signInWithPassword({ email, password: cadastroForm.senha })
    setSaving(false)
    if (erroLogin) {
      setModo('login')
      setLoginForm({ email, senha: '' })
      setError('Conta criada! Entre com seu e-mail e senha.')
    }
    // Se já veio com sessão (confirmação de e-mail desativada), o AuthGate
    // percebe a mudança de sessão sozinho e libera o app automaticamente.
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--page)] px-4 py-8">
      <div className="flex w-full max-w-3xl overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-warm">
        <div className="hidden w-64 shrink-0 items-center justify-center bg-[#eee9c3] sm:flex">
          <img
            src="/arte-tema.webp"
            loading="lazy"
            decoding="async"
            alt="Haverá maior alegria no céu por um só pecador que se arrepende — Lucas 15,7"
            className="h-full w-full object-contain"
          />
        </div>

        <div className="flex-1 p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-2.5">
            <img src="/logo-rosa.png" alt="O Importante é a Rosa!" className="h-11 w-11 object-contain" />
            <span className="leading-tight"><span className="block font-display text-xl font-medium uppercase tracking-wide text-brand-800">Minibar</span><span className="block text-xs text-stone-500">O Importante é a Rosa! · EJC PNSS</span></span>
          </div>

          <div className="mb-6 flex rounded-xl bg-sand-100 p-1">
            <button
              onClick={() => trocarModo('login')}
              className={`flex-1 rounded-lg py-2 text-sm font-medium transition ${
                modo === 'login' ? 'bg-white text-brand-800 shadow-sm' : 'text-stone-500'
              }`}
            >
              Entrar
            </button>
            <button
              onClick={() => trocarModo('cadastro')}
              className={`flex-1 rounded-lg py-2 text-sm font-medium transition ${
                modo === 'cadastro' ? 'bg-white text-brand-800 shadow-sm' : 'text-stone-500'
              }`}
            >
              Cadastre-se
            </button>
          </div>

          {confirmarEmail ? (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
              <p>
                Quase lá — enviamos um e-mail de confirmação para <strong>{confirmarEmail}</strong>.
                Abra o link do e-mail para ativar sua conta e depois volte aqui para entrar.
              </p>
              <button
                onClick={() => trocarModo('login')}
                className="mt-3 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 shadow-warm"
              >
                Já confirmei, ir para o login
              </button>
            </div>
          ) : modo === 'login' ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-stone-600">
                Entre com o login que você criou para vender durante o retiro.
              </p>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-stone-700">E-mail</label>
                <input
                  type="email"
                  autoFocus
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                  placeholder="voce@email.com"
                  className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-stone-700">Senha</label>
                <PasswordInput
                  value={loginForm.senha}
                  onChange={(senha) => setLoginForm((f) => ({ ...f, senha }))}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                  placeholder="Sua senha"
                  autoComplete="current-password"
                />
              </div>
              {error && <p className="text-sm text-rose-600">{error}</p>}
              <button
                onClick={handleLogin}
                disabled={saving}
                className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {saving ? 'Entrando...' : 'Entrar'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-xs text-brand-700">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Isso cria seu login pessoal para vender durante o retiro, e já te cadastra
                  automaticamente na aba de Vendedores.
                </span>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-stone-700">Nome completo</label>
                <input
                  autoFocus
                  value={cadastroForm.nome}
                  onChange={(e) => setCadastroForm((f) => ({ ...f, nome: e.target.value }))}
                  placeholder="Ex: Maria Silva"
                  className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-stone-700">
                  Telefone <span className="font-normal text-stone-400">(opcional)</span>
                </label>
                <input
                  value={cadastroForm.telefone}
                  onChange={(e) =>
                    setCadastroForm((f) => ({ ...f, telefone: formatTelefone(e.target.value) }))
                  }
                  inputMode="numeric"
                  placeholder="(00) 00000-0000"
                  className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-stone-700">E-mail</label>
                <input
                  type="email"
                  value={cadastroForm.email}
                  onChange={(e) => setCadastroForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="voce@email.com"
                  className="w-full rounded-xl border border-sand-200 bg-white px-3 py-2.5 text-stone-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-stone-700">Senha</label>
                <PasswordInput
                  value={cadastroForm.senha}
                  onChange={(senha) => setCadastroForm((f) => ({ ...f, senha }))}
                  placeholder="Sua senha"
                  autoComplete="new-password"
                />
                <p className="mt-1.5 text-xs text-stone-400">{DICA_SENHA}</p>
              </div>
              {error && <p className="text-sm text-rose-600">{error}</p>}
              <button
                onClick={handleCadastro}
                disabled={saving}
                className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {saving ? 'Criando...' : 'Criar conta'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
