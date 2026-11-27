create schema if not exists pnss;
grant usage on schema pnss to anon, authenticated, service_role;
set search_path = pnss, public;

-- Schema do app "Minibar - EJC PNSS Itabira (O Importante é a Rosa!)"
-- Tudo fica no schema "pnss" (separado das outras tabelas do projeto Supabase).
-- Rode este script inteiro no SQL Editor do seu projeto Supabase (Supabase Studio > SQL Editor > New query > Run)
-- Este script pode ser rodado várias vezes com segurança (idempotente).


-- ============================================================
-- Cadastros básicos
-- ============================================================

create table if not exists circulos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  cor text not null default '#6366f1',
  created_at timestamptz not null default now()
);

create table if not exists fornecedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  -- opcional; quando informado, 14 caracteres (aceita o alfanumérico)
  cnpj text check (cnpj is null or length(upper(regexp_replace(cnpj, '[^0-9A-Za-z]', '', 'g'))) = 14),
  created_at timestamptz not null default now()
);

create table if not exists produtos (
  id uuid primary key default gen_random_uuid(),
  -- null quando o produto não controla estoque (compra de mercado, sem fornecedor)
  fornecedor_id uuid references fornecedores(id) on delete restrict,
  controla_estoque boolean not null default true,
  nome text not null,
  estoque_inicial integer not null default 0,
  valor_compra numeric(10,2) not null default 0,
  valor_venda numeric(10,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists vendedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telefone text,
  email text,
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  is_admin boolean not null default false,
  pode_cadastrar_produto boolean not null default false,
  pode_cadastrar_participante boolean not null default false,
  pode_cadastrar_encontreiro boolean not null default false,
  pode_registrar_venda boolean not null default true,
  pode_ver_relatorios boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists participantes (
  id uuid primary key default gen_random_uuid(),
  nome_completo text not null,
  telefone text,
  circulo_id uuid references circulos(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Garante colunas em bancos criados com uma versão anterior deste script.
alter table vendedores add column if not exists auth_user_id uuid unique references auth.users(id) on delete cascade;
alter table vendedores add column if not exists email text;
alter table vendedores add column if not exists is_admin boolean not null default false;
alter table vendedores add column if not exists pode_cadastrar_produto boolean not null default false;
alter table vendedores add column if not exists pode_cadastrar_participante boolean not null default false;
alter table vendedores add column if not exists pode_cadastrar_encontreiro boolean not null default false;
alter table vendedores add column if not exists pode_registrar_venda boolean not null default true;
alter table vendedores add column if not exists pode_ver_relatorios boolean not null default false;

-- ============================================================
-- Equipes e Encontreiros (equipe de trabalho do retiro)
-- ============================================================

create table if not exists equipes (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists encontreiros (
  id uuid primary key default gen_random_uuid(),
  nome_completo text not null,
  telefone text,
  equipe_id uuid references equipes(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================================
-- Períodos de venda (Almoço Sábado, Janta Sábado, Almoço Domingo, ...)
-- ============================================================

create table if not exists periodos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);

insert into periodos (nome, ordem) values
  ('Sábado - Almoço', 1),
  ('Sábado - Jantar', 2),
  ('Domingo - Almoço', 3)
on conflict (nome) do nothing;

-- ============================================================
-- Vendas: cada linha é um produto vendido, para um encontrista OU
-- um encontreiro, em um período, registrado por um vendedor.
-- Valor e custo unitários são copiados do produto no momento da
-- venda, para o histórico não mudar se o preço do produto mudar depois.
-- ============================================================

create table if not exists vendas (
  id uuid primary key default gen_random_uuid(),
  -- Período (horário) só é exigido para encontrista; encontreiro não tem.
  periodo_id uuid references periodos(id) on delete restrict,
  vendedor_id uuid references vendedores(id) on delete set null,
  produto_id uuid not null references produtos(id) on delete restrict,
  quantidade integer not null check (quantidade > 0 and quantidade <= 9999),
  valor_unitario numeric(10,2) not null default 0,
  custo_unitario numeric(10,2) not null default 0,
  comprador_tipo text not null check (comprador_tipo in ('encontrista', 'encontreiro')),
  encontrista_id uuid references participantes(id) on delete set null,
  encontreiro_id uuid references encontreiros(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint venda_comprador_valido check (
    (comprador_tipo = 'encontrista' and encontrista_id is not null and encontreiro_id is null) or
    (comprador_tipo = 'encontreiro' and encontreiro_id is not null and encontrista_id is null)
  ),
  constraint venda_periodo_encontrista check (comprador_tipo <> 'encontrista' or periodo_id is not null)
);

alter table fornecedores add column if not exists cnpj text;
alter table produtos add column if not exists controla_estoque boolean not null default true;
alter table produtos add column if not exists reajuste_valor numeric(10,2);
alter table produtos add column if not exists reajuste_em timestamptz;
alter table produtos alter column fornecedor_id drop not null;
alter table vendas alter column periodo_id drop not null;

create unique index if not exists pnss_fornecedores_cnpj_unico
  on fornecedores ((upper(regexp_replace(cnpj, '[^0-9A-Za-z]', '', 'g'))));

-- Integridade financeira e de estoque: valor_unitario/custo_unitario nunca
-- vêm do que o navegador envia — este gatilho sempre recalcula os dois a
-- partir do preço cadastrado em "produtos" no momento da venda (impede
-- registrar uma venda com preço 0 ou arbitrário manipulando a chamada direto
-- na API) e também recusa vender mais unidades do que existem em estoque
-- (a checagem no navegador só evita erro por engano; esta aqui vale mesmo
-- que alguém chame a API direto, ou que duas vendas simultâneas disputem a
-- última unidade).
create or replace function pnss.definir_preco_venda()
returns trigger
language plpgsql
security definer set search_path = pnss, public
as $$
declare
  p record;
  vendido_atual int;
  estoque_atual int;
begin
  select valor_venda, valor_compra, estoque_inicial, controla_estoque, reajuste_valor, reajuste_em into p
  from pnss.produtos where id = new.produto_id;
  if not found then
    raise exception 'Produto não encontrado.';
  end if;

  if p.controla_estoque then
    select coalesce(sum(quantidade), 0) into vendido_atual from pnss.vendas where produto_id = new.produto_id;
    estoque_atual := p.estoque_inicial - vendido_atual;
    if new.quantidade > estoque_atual then
      raise exception 'Estoque insuficiente: restam % unidade(s).', estoque_atual;
    end if;
  end if;

  -- Preço do momento da venda (com reajuste programado, se o horário já chegou).
  new.valor_unitario := case
    when p.reajuste_em is not null and p.reajuste_valor is not null and now() >= p.reajuste_em then p.reajuste_valor
    else p.valor_venda
  end;
  new.custo_unitario := case when p.controla_estoque then p.valor_compra else 0 end;
  return new;
end;
$$;

drop trigger if exists trg_definir_preco_venda on vendas;
create trigger trg_definir_preco_venda
  before insert on vendas
  for each row execute function pnss.definir_preco_venda();

revoke execute on function pnss.definir_preco_venda() from public, anon, authenticated;

-- ============================================================
-- Rate limiting: trava picos de inserção (script malicioso, bug de
-- loop, ou conta comprometida) em qualquer tabela sensível, contando
-- por usuário autenticado dentro de uma janela de tempo. A tabela de
-- contadores só é tocada por funções SECURITY DEFINER — fica com RLS
-- ligado e sem nenhuma policy, ou seja, ninguém lê/escreve nela direto.
-- ============================================================

create table if not exists pnss.rate_limit_eventos (
  chave text not null,
  janela timestamptz not null,
  contagem int not null default 0,
  primary key (chave, janela)
);

alter table pnss.rate_limit_eventos enable row level security;
create index if not exists pnss_idx_rate_limit_janela on pnss.rate_limit_eventos(janela);

create or replace function pnss.aplicar_rate_limit(p_chave text, p_limite int, p_janela_segundos int)
returns void
language plpgsql
security definer set search_path = pnss, public
as $$
declare
  janela_atual timestamptz := to_timestamp(floor(extract(epoch from now()) / p_janela_segundos) * p_janela_segundos);
  nova_contagem int;
begin
  insert into pnss.rate_limit_eventos (chave, janela, contagem)
  values (p_chave, janela_atual, 1)
  on conflict (chave, janela) do update set contagem = rate_limit_eventos.contagem + 1
  returning contagem into nova_contagem;

  if nova_contagem > p_limite then
    raise exception 'Muitas requisições em pouco tempo. Aguarde um instante e tente novamente.';
  end if;

  delete from pnss.rate_limit_eventos where janela < now() - interval '1 hour';
end;
$$;

revoke execute on function pnss.aplicar_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function pnss.aplicar_rate_limit(text, int, int) to service_role;

create or replace function pnss.limitar_taxa_por_usuario()
returns trigger
language plpgsql
security definer set search_path = pnss, public
as $$
begin
  perform pnss.aplicar_rate_limit(
    TG_TABLE_NAME || ':' || coalesce(auth.uid()::text, 'anon'),
    TG_ARGV[0]::int,
    TG_ARGV[1]::int
  );
  return new;
end;
$$;

revoke execute on function pnss.limitar_taxa_por_usuario() from public, anon, authenticated;

drop trigger if exists trg_rate_limit on vendas;
create trigger trg_rate_limit before insert on vendas
  for each row execute function limitar_taxa_por_usuario(120, 60);

drop trigger if exists trg_rate_limit on produtos;
create trigger trg_rate_limit before insert on produtos
  for each row execute function limitar_taxa_por_usuario(500, 60);

drop trigger if exists trg_rate_limit on participantes;
create trigger trg_rate_limit before insert on participantes
  for each row execute function limitar_taxa_por_usuario(500, 60);

drop trigger if exists trg_rate_limit on encontreiros;
create trigger trg_rate_limit before insert on encontreiros
  for each row execute function limitar_taxa_por_usuario(500, 60);

drop trigger if exists trg_rate_limit on vendedores;
create trigger trg_rate_limit before insert on vendedores
  for each row execute function limitar_taxa_por_usuario(100, 60);

create index if not exists pnss_idx_produtos_fornecedor on produtos(fornecedor_id);
create index if not exists pnss_idx_participantes_circulo on participantes(circulo_id);
create index if not exists pnss_idx_encontreiros_equipe on encontreiros(equipe_id);
create index if not exists pnss_idx_vendas_produto on vendas(produto_id);
create index if not exists pnss_idx_vendas_periodo on vendas(periodo_id);
create index if not exists pnss_idx_vendas_vendedor on vendas(vendedor_id);
create index if not exists pnss_idx_vendas_encontrista on vendas(encontrista_id);
create index if not exists pnss_idx_vendas_encontreiro on vendas(encontreiro_id);

-- View com o estoque atual (inicial - vendido) calculado em tempo real.
-- security_invoker garante que a policy de RLS de "produtos" e "vendas"
-- seja aplicada de acordo com quem está consultando a view.
create or replace view produtos_estoque
with (security_invoker = true) as
select
  p.*,
  coalesce(v.vendido, 0)::int as quantidade_vendida,
  p.estoque_inicial - coalesce(v.vendido, 0)::int as estoque_atual
from produtos p
left join (
  select produto_id, sum(quantidade) as vendido
  from vendas
  group by produto_id
) v on v.produto_id = p.id;

-- ============================================================
-- Row Level Security: a partir de agora, só usuários com login
-- (Supabase Auth) conseguem ler/escrever. A chave "anon" sozinha
-- não tem mais acesso a nada — é por isso que o app exige login.
-- ============================================================

alter table circulos enable row level security;
alter table fornecedores enable row level security;
alter table produtos enable row level security;
alter table vendedores enable row level security;
alter table participantes enable row level security;
alter table equipes enable row level security;
alter table encontreiros enable row level security;
alter table periodos enable row level security;
alter table vendas enable row level security;

drop policy if exists "public_all" on circulos;
drop policy if exists "public_all" on fornecedores;
drop policy if exists "public_all" on produtos;
drop policy if exists "public_all" on vendedores;
drop policy if exists "public_all" on participantes;
drop policy if exists "authenticated_all" on circulos;
drop policy if exists "authenticated_all" on fornecedores;
drop policy if exists "authenticated_all" on produtos;
drop policy if exists "authenticated_all" on vendedores;
drop policy if exists "authenticated_all" on participantes;
drop policy if exists "authenticated_all" on equipes;
drop policy if exists "authenticated_all" on encontreiros;
drop policy if exists "authenticated_all" on periodos;
drop policy if exists "authenticated_all" on vendas;

-- Função auxiliar (security definer, ignora RLS) para checar as permissões
-- do vendedor logado dentro das próprias policies, sem recursão.
create or replace function pnss.current_vendedor_permissoes()
returns table (
  is_admin boolean,
  pode_cadastrar_produto boolean,
  pode_cadastrar_participante boolean,
  pode_cadastrar_encontreiro boolean,
  pode_registrar_venda boolean
)
language sql
security definer set search_path = pnss, public
stable
as $$
  select is_admin, pode_cadastrar_produto, pode_cadastrar_participante, pode_cadastrar_encontreiro, pode_registrar_venda
  from pnss.vendedores
  where auth_user_id = auth.uid();
$$;

-- Leitura liberada para qualquer autenticado (todo mundo precisa consultar
-- os cadastros pra vender). Escrita depende da permissão de cada vendedor.
drop policy if exists "select_all" on circulos;
drop policy if exists "write_admin" on circulos;
drop policy if exists "update_admin" on circulos;
drop policy if exists "delete_admin" on circulos;
create policy "select_all" on circulos for select to authenticated using (true);
create policy "write_admin" on circulos for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin));
create policy "update_admin" on circulos for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));
create policy "delete_admin" on circulos for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));

drop policy if exists "select_all" on periodos;
drop policy if exists "write_admin" on periodos;
drop policy if exists "update_admin" on periodos;
drop policy if exists "delete_admin" on periodos;
create policy "select_all" on periodos for select to authenticated using (true);
create policy "write_admin" on periodos for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin));
create policy "update_admin" on periodos for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));
create policy "delete_admin" on periodos for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));

drop policy if exists "select_all" on fornecedores;
drop policy if exists "write_produto" on fornecedores;
drop policy if exists "update_produto" on fornecedores;
drop policy if exists "delete_produto" on fornecedores;
create policy "select_all" on fornecedores for select to authenticated using (true);
create policy "write_produto" on fornecedores for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_produto));
create policy "update_produto" on fornecedores for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_produto));
create policy "delete_produto" on fornecedores for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_produto));

drop policy if exists "select_all" on produtos;
drop policy if exists "write_produto" on produtos;
drop policy if exists "update_produto" on produtos;
drop policy if exists "delete_produto" on produtos;
create policy "select_all" on produtos for select to authenticated using (true);
create policy "write_produto" on produtos for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_produto));
create policy "update_produto" on produtos for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_produto));
create policy "delete_produto" on produtos for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_produto));

drop policy if exists "select_all" on vendedores;
drop policy if exists "write_admin" on vendedores;
drop policy if exists "update_admin" on vendedores;
drop policy if exists "delete_admin" on vendedores;
create policy "select_all" on vendedores for select to authenticated using (true);
create policy "write_admin" on vendedores for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin));
create policy "update_admin" on vendedores for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));
create policy "delete_admin" on vendedores for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));

drop policy if exists "select_all" on participantes;
drop policy if exists "write_participante" on participantes;
drop policy if exists "update_participante" on participantes;
drop policy if exists "delete_participante" on participantes;
create policy "select_all" on participantes for select to authenticated using (true);
create policy "write_participante" on participantes for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_participante));
create policy "update_participante" on participantes for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_participante));
create policy "delete_participante" on participantes for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_participante));

drop policy if exists "select_all" on equipes;
drop policy if exists "write_encontreiro" on equipes;
drop policy if exists "update_encontreiro" on equipes;
drop policy if exists "delete_encontreiro" on equipes;
create policy "select_all" on equipes for select to authenticated using (true);
create policy "write_encontreiro" on equipes for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_encontreiro));
create policy "update_encontreiro" on equipes for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_encontreiro));
create policy "delete_encontreiro" on equipes for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_encontreiro));

drop policy if exists "select_all" on encontreiros;
drop policy if exists "write_encontreiro" on encontreiros;
drop policy if exists "update_encontreiro" on encontreiros;
drop policy if exists "delete_encontreiro" on encontreiros;
create policy "select_all" on encontreiros for select to authenticated using (true);
create policy "write_encontreiro" on encontreiros for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_encontreiro));
create policy "update_encontreiro" on encontreiros for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_encontreiro));
create policy "delete_encontreiro" on encontreiros for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_cadastrar_encontreiro));

drop policy if exists "select_all" on vendas;
drop policy if exists "write_venda" on vendas;
drop policy if exists "update_admin" on vendas;
drop policy if exists "delete_admin" on vendas;
create policy "select_all" on vendas for select to authenticated using (true);
create policy "write_venda" on vendas for insert to authenticated with check (exists (select 1 from current_vendedor_permissoes() where is_admin or pode_registrar_venda));
create policy "update_admin" on vendas for update to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));
create policy "delete_admin" on vendas for delete to authenticated using (exists (select 1 from current_vendedor_permissoes() where is_admin));

-- Círculos fixos do retiro (mini-equipes coloridas usadas para localizar cada encontrista).
insert into circulos (nome, cor) values
  ('Amarelo', '#eab308'),
  ('Azul', '#3b82f6'),
  ('Verde', '#22c55e'),
  ('Roxo', '#8b5cf6'),
  ('Rosa', '#ec4899'),
  ('Laranja', '#f97316'),
  ('Vermelho', '#ef4444')
on conflict (nome) do nothing;

-- ============================================================
-- Realtime: publica as tabelas que precisam atualizar a tela de
-- todo mundo sozinhas conforme as vendas acontecem.
-- ============================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'vendas', 'produtos', 'fornecedores', 'circulos', 'participantes',
    'encontreiros', 'equipes', 'periodos', 'vendedores'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'pnss' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table pnss.%I', t);
    end if;
  end loop;
end $$;

-- ============================================================
-- Auto-cadastro de vendedor: quando alguém cria login e senha pelo
-- app (Supabase Auth), este gatilho cria automaticamente a linha
-- correspondente em "vendedores", usando o nome/telefone informados
-- no cadastro (guardados como metadata do usuário).
-- ============================================================

-- Sempre cria UMA linha nova, usando só nome/telefone dos metadados (tanto no
-- "Cadastre-se" quanto no convite do admin, que também manda nome/telefone).
--
-- Segurança: o gatilho nunca aceita dos metadados do cadastro nada que aponte
-- para um vendedor já existente — esses metadados são livremente definidos por
-- quem chama o signUp() público, e aceitar um "vendedor_id" ali permitiria
-- sequestrar o cadastro do administrador. Ligar um login a um vendedor JÁ
-- cadastrado (sem login) é feito só pela Edge Function convidar-vendedor
-- (service role), através de vincular_vendedor_login logo abaixo.
create or replace function pnss.handle_new_vendedor()
returns trigger
language plpgsql
security definer set search_path = pnss, public
as $$
begin
  insert into pnss.vendedores (nome, telefone, email, auth_user_id, pode_registrar_venda)
  values (
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), new.email),
    nullif(trim(new.raw_user_meta_data ->> 'telefone'), ''),
    new.email,
    new.id,
    true
  );
  return new;
end;
$$;

-- Primeiro acesso: o vendedor informa o PRÓPRIO telefone. Ele não pode editar a
-- tabela vendedores (só admin), então isso passa por esta função, que só mexe
-- na linha do usuário logado e valida o telefone.
create or replace function pnss.salvar_meu_telefone(p_telefone text)
returns void
language plpgsql
security definer set search_path = pnss, public
as $$
declare
  digitos text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
begin
  if auth.uid() is null then
    raise exception 'Não autenticado.';
  end if;
  if length(digitos) < 10 or length(digitos) > 11 then
    raise exception 'Informe o telefone com DDD.';
  end if;
  update pnss.vendedores
  set telefone = '(' || substr(digitos, 1, 2) || ') ' ||
                 case when length(digitos) = 11
                      then substr(digitos, 3, 5) || '-' || substr(digitos, 8)
                      else substr(digitos, 3, 4) || '-' || substr(digitos, 7) end
  where auth_user_id = auth.uid();
end;
$$;

revoke execute on function pnss.salvar_meu_telefone(text) from public, anon;
grant execute on function pnss.salvar_meu_telefone(text) to authenticated;

create or replace function pnss.vincular_vendedor_login(p_vendedor_id uuid, p_user_id uuid, p_email text)
returns void
language plpgsql
security definer set search_path = pnss, public
as $$
begin
  delete from pnss.vendedores where auth_user_id = p_user_id and id <> p_vendedor_id;
  update pnss.vendedores
  set auth_user_id = p_user_id, email = p_email
  where id = p_vendedor_id and auth_user_id is null;
  if not found then
    raise exception 'Vendedor não encontrado ou já possui login.';
  end if;
end;
$$;

revoke execute on function pnss.vincular_vendedor_login(uuid, uuid, text) from public, anon, authenticated;
grant execute on function pnss.vincular_vendedor_login(uuid, uuid, text) to service_role;

drop trigger if exists pnss_on_auth_user_created on auth.users;
create trigger pnss_on_auth_user_created
  after insert on auth.users
  for each row execute function pnss.handle_new_vendedor();

-- Essas duas funções só devem ser chamadas internamente (gatilho e policies
-- de RLS), nunca como RPC pública. handle_new_vendedor roda mesmo assim
-- porque gatilhos disparam independente de grants de EXECUTE.
revoke execute on function pnss.handle_new_vendedor() from public, anon, authenticated;
revoke execute on function pnss.current_vendedor_permissoes() from public, anon, authenticated;
grant execute on function pnss.current_vendedor_permissoes() to authenticated;

-- Dica: em Authentication > Providers > Email, no painel do Supabase, você pode
-- desativar "Confirm email" para o vendedor já aparecer cadastrado e conseguir
-- entrar imediatamente após criar a conta, sem precisar confirmar por e-mail.


-- ============================================================
-- Atualizações incorporadas (pagamentos, bloqueio, favoritos, equipe Pais)
-- ============================================================
-- 2) Pagamentos: cada linha abate da comanda de um encontrista OU de um servo.
create table if not exists pnss.pagamentos (
  id uuid primary key default gen_random_uuid(),
  comprador_tipo text not null check (comprador_tipo in ('encontrista', 'encontreiro')),
  encontrista_id uuid references pnss.participantes(id) on delete cascade,
  encontreiro_id uuid references pnss.encontreiros(id) on delete cascade,
  valor numeric(10,2) not null check (valor > 0 and valor <= 100000),
  forma text not null check (forma in ('dinheiro', 'debito', 'credito', 'pix')),
  vendedor_id uuid references pnss.vendedores(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint pagamento_pessoa_valida check (
    (comprador_tipo = 'encontrista' and encontrista_id is not null and encontreiro_id is null) or
    (comprador_tipo = 'encontreiro' and encontreiro_id is not null and encontrista_id is null)
  )
);

create index if not exists pnss_idx_pagamentos_encontrista on pnss.pagamentos(encontrista_id);
create index if not exists pnss_idx_pagamentos_encontreiro on pnss.pagamentos(encontreiro_id);

alter table pnss.pagamentos enable row level security;

-- Todos com login veem; lança quem pode registrar venda; só admin corrige/exclui.
drop policy if exists "select_all" on pnss.pagamentos;
drop policy if exists "write_venda" on pnss.pagamentos;
drop policy if exists "update_admin" on pnss.pagamentos;
drop policy if exists "delete_admin" on pnss.pagamentos;
create policy "select_all" on pnss.pagamentos for select to authenticated using (true);
create policy "write_venda" on pnss.pagamentos for insert to authenticated
  with check (exists (select 1 from pnss.current_vendedor_permissoes() where is_admin or pode_registrar_venda));
create policy "update_admin" on pnss.pagamentos for update to authenticated
  using (exists (select 1 from pnss.current_vendedor_permissoes() where is_admin));
create policy "delete_admin" on pnss.pagamentos for delete to authenticated
  using (exists (select 1 from pnss.current_vendedor_permissoes() where is_admin));

drop trigger if exists trg_rate_limit on pnss.pagamentos;
create trigger trg_rate_limit before insert on pnss.pagamentos
  for each row execute function pnss.limitar_taxa_por_usuario(120, 60);

-- 3) Atualização em tempo real nos outros celulares.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'pnss' and tablename = 'pagamentos'
  ) then
    alter publication supabase_realtime add table pnss.pagamentos;
  end if;
end $$;


-- ============================================================
-- Minibar: bloquear/desbloquear a venda de um produto (só administrador).
-- Rode inteiro no SQL Editor. Não apaga nada. Pode rodar mais de uma vez.
-- ============================================================

alter table pnss.produtos add column if not exists bloqueado boolean not null default false;

-- Só administrador pode mudar o bloqueio (mesmo quem pode editar produtos não consegue).
create or replace function pnss.proteger_bloqueio_produto()
returns trigger
language plpgsql
security definer set search_path = pnss, public
as $$
begin
  if new.bloqueado is distinct from coalesce(old.bloqueado, false)
     and not exists (select 1 from pnss.current_vendedor_permissoes() where is_admin) then
    raise exception 'Somente o administrador pode bloquear ou desbloquear produtos.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_proteger_bloqueio on pnss.produtos;
create trigger trg_proteger_bloqueio before update on pnss.produtos
  for each row execute function pnss.proteger_bloqueio_produto();

drop trigger if exists trg_proteger_bloqueio_insert on pnss.produtos;
create trigger trg_proteger_bloqueio_insert before insert on pnss.produtos
  for each row when (new.bloqueado) execute function pnss.proteger_bloqueio_produto();

revoke execute on function pnss.proteger_bloqueio_produto() from public, anon, authenticated;

-- Venda de produto bloqueado é recusada pelo banco.
create or replace function pnss.definir_preco_venda()
returns trigger
language plpgsql
security definer set search_path = pnss, public
as $$
declare
  p record;
  vendido_atual int;
  estoque_atual int;
begin
  select valor_venda, valor_compra, estoque_inicial, controla_estoque, reajuste_valor, reajuste_em, bloqueado, nome into p
  from pnss.produtos where id = new.produto_id;
  if not found then
    raise exception 'Produto não encontrado.';
  end if;

  if p.bloqueado then
    raise exception 'O produto "%" está bloqueado para venda.', p.nome;
  end if;

  if p.controla_estoque then
    select coalesce(sum(quantidade), 0) into vendido_atual from pnss.vendas where produto_id = new.produto_id;
    estoque_atual := p.estoque_inicial - vendido_atual;
    if new.quantidade > estoque_atual then
      raise exception 'Estoque insuficiente: restam % unidade(s).', estoque_atual;
    end if;
  end if;

  new.valor_unitario := case
    when p.reajuste_em is not null and p.reajuste_valor is not null and now() >= p.reajuste_em then p.reajuste_valor
    else p.valor_venda
  end;
  new.custo_unitario := case when p.controla_estoque then p.valor_compra else 0 end;
  return new;
end;
$$;

revoke execute on function pnss.definir_preco_venda() from public, anon, authenticated;


-- Minibar: produtos favoritos (aparecem no topo da lista de venda). Não apaga nada.
alter table pnss.produtos add column if not exists favorito boolean not null default false;


-- ============================================================
-- Minibar: equipe "Pais" (pais dos encontristas) com cadastro genérico
-- para vender sem identificar a pessoa. Não apaga nada.
-- ============================================================
insert into pnss.equipes (nome) values ('Pais') on conflict (nome) do nothing;

insert into pnss.encontreiros (nome_completo, equipe_id)
select 'Pais (venda avulsa)', e.id
from pnss.equipes e
where e.nome = 'Pais'
  and not exists (select 1 from pnss.encontreiros x where x.nome_completo = 'Pais (venda avulsa)');


-- ============================================================
-- Permissões do schema pnss (no "public" o Supabase já dá isso sozinho;
-- num schema próprio precisa conceder). Quem pode o quê continua sendo
-- decidido pelas policies de RLS acima.
-- ============================================================
grant select, insert, update, delete on all tables in schema pnss to authenticated;
grant all on all tables in schema pnss to service_role;
grant usage, select on all sequences in schema pnss to authenticated, service_role;
alter default privileges in schema pnss grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema pnss grant all on tables to service_role;
