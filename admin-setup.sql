-- ============================================================
-- Aroma & Grão — Configuração do Painel Administrativo
-- ------------------------------------------------------------
-- COMO USAR:
--   Supabase → SQL Editor → New query → cole TUDO → Run.
--   Este script é IDEMPOTENTE: pode ser rodado mais de uma vez
--   sem erro nem duplicação de dados.
-- ============================================================


-- ============================================================
-- PASSO 1 — Adicionar a coluna "role" na tabela profiles
-- (distingue usuário comum de administrador)
-- ============================================================
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';


-- ============================================================
-- PASSO 2 — Função auxiliar: verifica se o usuário logado é admin
-- (usada pelas políticas RLS abaixo)
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    );
$$;


-- ============================================================
-- PASSO 3 — Políticas RLS: admin lê/altera TODOS os dados
-- As políticas dos usuários comuns continuam intactas;
-- estas novas se somam a elas.
-- ============================================================

-- profiles: admin vê todos
DROP POLICY IF EXISTS "admin_select_all_profiles"  ON public.profiles;
CREATE POLICY "admin_select_all_profiles" ON public.profiles
    FOR SELECT USING (is_admin());

DROP POLICY IF EXISTS "admin_update_all_profiles"  ON public.profiles;
CREATE POLICY "admin_update_all_profiles" ON public.profiles
    FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());

-- orders: admin vê e atualiza todos
DROP POLICY IF EXISTS "admin_select_all_orders"    ON public.orders;
CREATE POLICY "admin_select_all_orders" ON public.orders
    FOR SELECT USING (is_admin());

DROP POLICY IF EXISTS "admin_update_all_orders"    ON public.orders;
CREATE POLICY "admin_update_all_orders" ON public.orders
    FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());

-- favorites: admin vê todos (para métricas de produtos desejados)
DROP POLICY IF EXISTS "admin_select_all_favorites" ON public.favorites;
CREATE POLICY "admin_select_all_favorites" ON public.favorites
    FOR SELECT USING (is_admin());


-- ============================================================
-- PASSO 4 — Tabela: marketing_spend (gastos com anúncios)
-- Registra manualmente os investimentos em Google Ads,
-- Meta Ads etc., para calcular ROI e lucro real.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.marketing_spend (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    platform    text        NOT NULL,           -- 'Google Ads', 'Meta Ads', etc.
    amount      numeric(10,2) NOT NULL,
    description text,
    spend_date  date        NOT NULL DEFAULT CURRENT_DATE,
    created_at  timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.marketing_spend TO authenticated;

ALTER TABLE public.marketing_spend ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_all_marketing_spend"  ON public.marketing_spend;
CREATE POLICY "admin_all_marketing_spend" ON public.marketing_spend
    FOR ALL USING (is_admin()) WITH CHECK (is_admin());


-- ============================================================
-- PASSO 5 — DEFINA VOCÊ COMO ADMINISTRADOR
-- Descomente a linha abaixo, troque pelo seu e-mail e rode.
-- ============================================================
-- UPDATE public.profiles
-- SET role = 'admin'
-- WHERE id = (SELECT id FROM auth.users WHERE email = 'victoreduardoramos50@gmail.com');
