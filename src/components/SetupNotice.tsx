import { Database, FlaskConical } from 'lucide-react'
import { ativarModoTeste } from '../lib/supabase'

export function SetupNotice() {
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
          <div className="mb-5 flex items-center gap-2.5 sm:hidden">
            <img src="/logo-rosa.png" alt="O Importante é a Rosa!" className="h-11 w-11 object-contain" />
            <span className="leading-tight"><span className="block font-display text-xl font-medium uppercase tracking-wide text-brand-800">Minibar</span><span className="block text-xs text-stone-500">O Importante é a Rosa! · EJC PNSS</span></span>
          </div>

          <button
            onClick={ativarModoTeste}
            className="mb-5 flex w-full items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-left hover:bg-brand-100"
          >
            <FlaskConical className="h-5 w-5 shrink-0 text-brand-600" />
            <span>
              <span className="block text-sm font-semibold text-stone-900">
                Testar agora, sem configurar nada
              </span>
              <span className="block text-xs text-brand-600">
                Os dados ficam só neste navegador, pra você validar o app antes de ligar o banco de
                dados de verdade.
              </span>
            </span>
          </button>

          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gold-400/40 text-brand-700">
            <Database className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold text-stone-900">Falta conectar o banco de dados</h1>
          <p className="mt-2 text-sm text-stone-600">
            Quando estiver pronto para usar de verdade no retiro (com todos os celulares
            sincronizados), este app usa o Supabase para guardar os dados na nuvem. Siga os passos
            abaixo (só precisa fazer uma vez):
          </p>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-stone-700">
            <li>
              Crie uma conta gratuita em{' '}
              <span className="font-medium text-brand-600">supabase.com</span> e um novo projeto.
            </li>
            <li>
              No projeto, abra <span className="font-medium">SQL Editor</span> → New query, cole o
              conteúdo do arquivo <code className="rounded bg-sand-100 px-1 py-0.5">supabase/schema.sql</code>{' '}
              do projeto e clique em Run.
            </li>
            <li>
              Em <span className="font-medium">Project Settings → API</span>, copie a{' '}
              <span className="font-medium">Project URL</span> e a chave{' '}
              <span className="font-medium">anon public</span>.
            </li>
            <li>
              Crie o arquivo <code className="rounded bg-sand-100 px-1 py-0.5">.env</code> na raiz do
              projeto (copiando o <code className="rounded bg-sand-100 px-1 py-0.5">.env.example</code>)
              e cole os dois valores.
            </li>
            <li>Reinicie o servidor (pare e rode de novo).</li>
          </ol>
          <p className="mt-4 text-xs text-stone-400">
            Veja o README do projeto para o passo a passo completo com prints.
          </p>
        </div>
      </div>
    </div>
  )
}
