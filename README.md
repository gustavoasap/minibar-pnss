# Minibar - EJC PNSS Itabira ("O Importante é a Rosa!")

App web para gerenciar a venda de mercadorias em consignação durante o retiro: cadastro de
produtos, vendedores, encontristas e servos, registro de vendas, comandas com pagamento e
relatórios. Feito para uso principalmente pelo celular, com visão em tabela pelo computador.

Duplicado do Minibar do VI EJC Angelus, com identidade visual nova e **base de dados própria e
vazia** (nada foi migrado do outro app).

## Infraestrutura

- **Banco de dados:** projeto Supabase "Gustavo - Pessoal", isolado no schema **`pnss`**
  (as tabelas do app ficam todas em `pnss.*`, separadas das demais tabelas do projeto).
  O app acessa com `db: { schema: 'pnss' }` em `src/lib/supabase.ts`.
  - Script completo do banco: [`supabase/schema-pnss.sql`](supabase/schema-pnss.sql).
  - O schema foi exposto na API com `alter role authenticator set pgrst.db_schemas = 'public, graphql_public, pnss'`.
    Se algum dia mudar os "Exposed schemas" no painel (Settings → Data API), mantenha o `pnss` na lista.
  - Edge Function de logins: `pnss-convidar-vendedor`.
  - Para apagar tudo depois do retiro: `drop schema pnss cascade;` e
    `drop trigger if exists pnss_on_auth_user_created on auth.users;`.
- **Hospedagem:** Vercel, projeto `minibar-pnss`, com as variáveis `VITE_SUPABASE_URL` e
  `VITE_SUPABASE_ANON_KEY`.
- **Datas do retiro:** `src/lib/retiro.ts` (sábado 28/11, domingo 29/11).

## Rodar no computador

Copie `.env.example` para `.env`, preencha as duas variáveis e rode `npm install` e `npm run dev`
(ou dê duplo clique em `run.bat`).

## O que já está pronto

- **Produtos**: cadastro um a um (fornecedor, produto, estoque inicial, valor de custo e valor de
  venda) ou em lote por planilha Excel/CSV, com detecção automática das colunas. Fornecedores que
  ainda não existem são cadastrados automaticamente a partir do nome que aparecer na planilha (tanto
  no cadastro manual — via "+ Cadastrar novo fornecedor" — quanto na importação). Mostra estoque
  total, valor potencial de venda e margem potencial.
- **Vendedores**: cadastro um a um ou em lote por planilha (nome e telefone). Além disso, qualquer
  vendedor pode criar seu próprio login e senha direto pelo app (botão "É vendedor? Crie seu login
  aqui", disponível quando o Supabase já está conectado) — isso já cadastra a pessoa automaticamente
  nesta aba, sem o organizador precisar digitar nada. Quem tem login aparece com a marca "Login
  criado".
- **Encontristas**: cadastro manual (nome, telefone, círculo) ou em lote por planilha Excel/CSV,
  com detecção automática das colunas. Os círculos (mini-equipes coloridas usadas para localizar
  cada participante) são fixos: Amarelo, Azul, Verde, Roxo, Rosa, Laranja e Vermelho — na
  importação, o nome do círculo na planilha é reconhecido automaticamente (com ou sem a palavra
  "Círculo" na frente, ex: "Círculo Azul" ou só "Azul").

Todas as três telas de importação baixam um modelo de planilha já formatado (botão "Baixar planilha
modelo"), então não precisa montar a planilha do zero.

## Segurança

Por simplicidade (sem necessidade de login para a equipe toda durante o evento), qualquer pessoa
com o link do app consegue ler e editar os dados — não é um app de uso público, então não
compartilhe o link fora da equipe/organização do retiro.

## Estrutura

- `src/pages/` — as três telas principais (Produtos, Vendedores, Encontristas)
- `src/components/` — modal (Sheet), seletor de círculo com cor, seletor com criação inline,
  importador de planilha, toasts
- `src/hooks/` — acesso aos dados no Supabase (um hook por tabela)
- `supabase/schema-pnss.sql` — script para criar as tabelas no Supabase (schema pnss)
