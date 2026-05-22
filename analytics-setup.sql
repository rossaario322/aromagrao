-- ============================================================
-- Aroma & Grão — Setup do sistema de Analytics / Métricas
-- ------------------------------------------------------------
-- Rastreia VISITANTES do site (mesmo sem login).
--
-- Rode este script INTEIRO no SQL Editor do Supabase.
-- É idempotente: pode rodar de novo sem problema.
--
-- ⚠️ PRÉ-REQUISITO: rode antes o `admin-setup.sql`, porque este
--    script usa a função public.is_admin() criada lá.
-- ============================================================


-- ============================================================
-- PASSO 1 — Tabela de eventos
-- ------------------------------------------------------------
-- UMA linha = UM evento (uma visita, um clique em produto, etc).
-- Tudo (sessões, visitantes únicos, conversão, funil) é calculado
-- a partir desta tabela. Modelo simples e escalável.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.analytics_events (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    -- tipo do evento (ver lista permitida no CHECK abaixo)
    event_type     text NOT NULL,

    -- identidade do visitante (sem login)
    visitor_id     text NOT NULL,   -- fixo no navegador  -> visitante único
    session_id     text NOT NULL,   -- expira em 30 min   -> uma "visita"
    user_id        uuid REFERENCES auth.users(id) ON DELETE SET NULL,

    -- contexto da página
    page           text,
    page_title     text,
    referrer       text,

    -- origem do tráfego
    traffic_source text,            -- Direto / Busca orgânica / Social / ...
    utm_source     text,
    utm_medium     text,
    utm_campaign   text,

    -- dados de produto / valor (para product_view, add_to_cart, purchase)
    product_id     text,
    product_name   text,
    value          numeric(10,2),

    -- dispositivo e extras
    device         text,            -- mobile / tablet / desktop
    meta           jsonb,

    created_at     timestamptz NOT NULL DEFAULT now(),

    -- ---- Proteções contra lixo / spam ----
    CONSTRAINT chk_event_type CHECK (event_type IN (
        'session_start','page_view','product_view',
        'add_to_cart','begin_checkout','purchase'
    )),
    CONSTRAINT chk_visitor_len CHECK (char_length(visitor_id) BETWEEN 6 AND 64),
    CONSTRAINT chk_session_len CHECK (char_length(session_id) BETWEEN 6 AND 64),
    CONSTRAINT chk_page_len    CHECK (page     IS NULL OR char_length(page)     <= 300),
    CONSTRAINT chk_ref_len     CHECK (referrer IS NULL OR char_length(referrer) <= 500),
    CONSTRAINT chk_value       CHECK (value    IS NULL OR value BETWEEN 0 AND 1000000)
);

-- Índices para os filtros do painel (período, tipo, sessão, visitante)
CREATE INDEX IF NOT EXISTS idx_ae_created  ON public.analytics_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ae_type     ON public.analytics_events (event_type);
CREATE INDEX IF NOT EXISTS idx_ae_session  ON public.analytics_events (session_id);
CREATE INDEX IF NOT EXISTS idx_ae_visitor  ON public.analytics_events (visitor_id);


-- ============================================================
-- PASSO 2 — Row Level Security (RLS)
-- ------------------------------------------------------------
-- Regra de ouro:
--   • Qualquer visitante (anônimo) pode INSERIR eventos.
--   • Só o ADMIN pode LER os eventos.
--   • Ninguém pode ATUALIZAR nem APAGAR pelo site.
-- ============================================================
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

-- INSERT: liberado para visitantes anônimos e logados.
-- O WITH CHECK impede dois abusos:
--   1. event_type inválido (lixo);
--   2. um usuário "se passar" por outro (user_id tem de ser o próprio
--      ou NULL — anônimo nunca tem auth.uid()).
DROP POLICY IF EXISTS "analytics_insert_publico" ON public.analytics_events;
CREATE POLICY "analytics_insert_publico"
    ON public.analytics_events
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (
        event_type IN (
            'session_start','page_view','product_view',
            'add_to_cart','begin_checkout','purchase'
        )
        AND (user_id IS NULL OR user_id = auth.uid())
    );

-- SELECT: somente administradores.
DROP POLICY IF EXISTS "analytics_select_admin" ON public.analytics_events;
CREATE POLICY "analytics_select_admin"
    ON public.analytics_events
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

-- (Sem policy de UPDATE/DELETE = ninguém atualiza nem apaga pelo frontend.)


-- ============================================================
-- PASSO 3 — Realtime (analytics "ao vivo")
-- ------------------------------------------------------------
-- Coloca a tabela na publicação de Realtime para o painel
-- receber novos eventos na hora. O bloco DO ignora o erro
-- caso a tabela já esteja na publicação (mantém idempotente).
-- ============================================================
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.analytics_events;
EXCEPTION
    WHEN duplicate_object THEN NULL;  -- já estava na publicação
END $$;


-- ============================================================
-- PASSO 4 (opcional) — VIEW de sessões
-- ------------------------------------------------------------
-- Agrega os eventos por sessão. Útil para consultas SQL diretas.
-- O painel já calcula isso no navegador, então esta view é só
-- um bônus. `security_invoker = on` faz a view respeitar o RLS
-- da tabela (continua sendo só-admin).
-- ============================================================
CREATE OR REPLACE VIEW public.analytics_sessions
WITH (security_invoker = on) AS
SELECT
    session_id,
    min(visitor_id)                                          AS visitor_id,
    min(created_at)                                          AS started_at,
    max(created_at)                                          AS last_seen_at,
    EXTRACT(EPOCH FROM max(created_at) - min(created_at))::int AS duration_seconds,
    count(*) FILTER (WHERE event_type = 'page_view')          AS page_views,
    (count(*) FILTER (WHERE event_type = 'page_view') <= 1)   AS is_bounce,
    bool_or(event_type = 'purchase')                          AS converted,
    (array_agg(page           ORDER BY created_at))[1]        AS entry_page,
    (array_agg(traffic_source ORDER BY created_at))[1]        AS traffic_source,
    (array_agg(device         ORDER BY created_at))[1]        AS device
FROM public.analytics_events
GROUP BY session_id;


-- ============================================================
-- PRONTO. Confira se a tabela foi criada:
--   SELECT count(*) FROM public.analytics_events;
-- ============================================================
