-- ============================================================
-- Aroma & Grão — Configuração do banco de dados no Supabase
-- ------------------------------------------------------------
-- COMO USAR:
--   Supabase → SQL Editor → New query → cole TUDO → Run.
--   Este script é IDEMPOTENTE: pode ser rodado quantas vezes
--   quiser sem dar erro nem duplicar dados.
--
-- Este arquivo substitui e consolida os antigos schema.sql,
-- fix_database.sql e fix_security.sql.
-- ============================================================

-- ------------------------------------------------------------
-- Tabela: profiles  (dados extras do usuário; o e-mail/senha
-- ficam na tabela interna auth.users, gerida pelo Supabase)
-- ------------------------------------------------------------
create table if not exists public.profiles (
    id          uuid primary key references auth.users (id) on delete cascade,
    name        text,
    created_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Tabela: favorites  (cafés salvos pelo usuário)
-- gen_random_uuid() é nativo do Postgres 13+ (não precisa de
-- extensão — o antigo uuid_generate_v4() exigia uuid-ossp e
-- fazia o CREATE TABLE falhar quando a extensão não existia).
-- ------------------------------------------------------------
create table if not exists public.favorites (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null references auth.users (id) on delete cascade,
    coffee_id   text not null,
    coffee_data jsonb not null,
    created_at  timestamptz not null default now(),
    unique (user_id, coffee_id)
);

-- ------------------------------------------------------------
-- Tabela: orders  (histórico de pedidos / assinaturas)
-- ------------------------------------------------------------
create table if not exists public.orders (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null references auth.users (id) on delete cascade,
    order_data  jsonb not null,
    created_at  timestamptz not null default now()
);

-- ============================================================
-- Privilégios + Row Level Security (RLS)
-- ------------------------------------------------------------
-- O GRANT libera a operação no nível da tabela; o RLS garante
-- que cada usuário só enxergue/altere as PRÓPRIAS linhas.
-- ============================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles  to authenticated;
grant select, insert, update, delete on public.favorites to authenticated;
grant select, insert, update, delete on public.orders    to authenticated;

alter table public.profiles  enable row level security;
alter table public.favorites enable row level security;
alter table public.orders    enable row level security;

-- ----- Políticas: profiles -----
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
    for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
    for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
    for insert with check (auth.uid() = id);

-- ----- Políticas: favorites (CRUD apenas nas próprias linhas) -----
drop policy if exists "favorites_all_own" on public.favorites;
create policy "favorites_all_own" on public.favorites
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ----- Políticas: orders (CRUD apenas nas próprias linhas) -----
drop policy if exists "orders_all_own" on public.orders;
create policy "orders_all_own" on public.orders
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- Trigger: cria um profile automaticamente a cada novo usuário
-- ------------------------------------------------------------
-- IMPORTANTE: o bloco EXCEPTION garante que, se a criação do
-- profile falhar por qualquer motivo, o CADASTRO DO USUÁRIO
-- NÃO É BLOQUEADO. Antes, um erro aqui derrubava o signUp
-- inteiro — e nenhum usuário aparecia no Supabase.
--
-- SECURITY DEFINER + SET search_path: a função roda com
-- privilégios elevados, então o search_path é fixado para
-- evitar injeção de search_path.
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into public.profiles (id, name)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''))
    on conflict (id) do nothing;
    return new;
exception
    when others then
        raise warning 'handle_new_user falhou para % : %', new.id, sqlerrm;
        return new;  -- nunca bloqueia o cadastro
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();
