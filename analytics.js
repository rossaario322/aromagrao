/* ============================================================
   Aroma & Grão — Rastreamento de visitantes (Analytics)
   ------------------------------------------------------------
   Roda em TODAS as páginas públicas do site. Registra eventos
   na tabela `analytics_events` do Supabase, mesmo para quem
   NÃO está logado.

   Depende de: supabase-client.js  (e, se houver, cart.js)
   Carregar SEMPRE depois desses dois.

   Eventos registrados:
     session_start  — primeira página de uma nova visita
     page_view      — cada página aberta
     product_view   — um card de produto apareceu na tela
     add_to_cart    — produto adicionado ao carrinho
     begin_checkout — entrou na página de checkout
     purchase       — compra finalizada (disparado pelo checkout.js)

   Conceitos:
     visitor_id  -> guardado em localStorage   = VISITANTE ÚNICO
                    (some só se o usuário limpar o navegador)
     session_id  -> guardado em sessionStorage = UMA VISITA
                    (expira após 30 min sem atividade)
   ============================================================ */
(function () {
    'use strict';

    var supabase = window.supabaseClient || null;
    if (!supabase) return;  /* sem Supabase não há o que registrar */

    /* ============================================================
       1. PROTEÇÃO CONTRA BOTS
       ------------------------------------------------------------
       Bots/crawlers inflam as métricas. Se identificarmos um,
       simplesmente não registramos nada.
       ============================================================ */
    function isBot() {
        /* navegador automatizado (Selenium, Puppeteer, etc.) */
        if (navigator.webdriver) return true;

        var ua = (navigator.userAgent || '').toLowerCase();
        if (!ua) return true;  /* sem user-agent = quase sempre bot */

        var botPattern = /bot|crawl|spider|slurp|headless|phantom|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|curl|wget|python-requests|axios|http-client|facebookexternalhit|whatsapp|telegrambot|preview|scan/i;
        return botPattern.test(ua);
    }
    if (isBot()) return;

    /* ============================================================
       2. IDENTIDADE — visitante e sessão
       ============================================================ */
    function uuid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        /* fallback para navegadores antigos */
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            var r = Math.random() * 16 | 0;
            var v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    }

    var SESSION_TTL = 30 * 60 * 1000;        /* 30 minutos sem atividade encerra a sessão */
    var K_VISITOR   = 'ag_visitor_id';
    var K_SESSION   = 'ag_session_id';
    var K_LASTSEEN  = 'ag_last_seen';

    /* ---- visitante único (persiste para sempre no navegador) ---- */
    var visitorId;
    try {
        visitorId = localStorage.getItem(K_VISITOR);
        if (!visitorId) { visitorId = uuid(); localStorage.setItem(K_VISITOR, visitorId); }
    } catch (e) {
        /* navegador sem localStorage (aba anônima restrita): usa id temporário */
        visitorId = uuid();
    }

    /* ---- sessão (nova visita se passaram +30 min da última atividade) ---- */
    var now = Date.now();
    var lastSeen = 0, sessionId = null;
    try {
        lastSeen  = Number(localStorage.getItem(K_LASTSEEN) || 0);
        sessionId = sessionStorage.getItem(K_SESSION);
    } catch (e) { /* ignora */ }

    var isNewSession = false;
    if (!sessionId || (now - lastSeen) > SESSION_TTL) {
        sessionId = uuid();
        isNewSession = true;
    }
    try {
        sessionStorage.setItem(K_SESSION, sessionId);
        localStorage.setItem(K_LASTSEEN, String(now));
    } catch (e) { /* ignora */ }

    function touchSession() {
        try { localStorage.setItem(K_LASTSEEN, String(Date.now())); } catch (e) {}
    }

    /* ============================================================
       3. ORIGEM DO TRÁFEGO
       ============================================================ */
    var params = new URLSearchParams(location.search);
    var utm = {
        source:   (params.get('utm_source')   || '').slice(0, 100) || null,
        medium:   (params.get('utm_medium')   || '').slice(0, 100) || null,
        campaign: (params.get('utm_campaign') || '').slice(0, 100) || null
    };
    var referrer = document.referrer || '';

    function classifyTraffic() {
        /* 1º: parâmetros UTM (anúncios, campanhas) */
        if (utm.medium) {
            var m = utm.medium.toLowerCase();
            if (/cpc|ppc|paid|ads|display/.test(m)) return 'Tráfego pago';
            if (/social/.test(m))                   return 'Social';
            if (/email|e-mail/.test(m))             return 'E-mail';
            return 'Campanha';
        }
        /* 2º: pela referência (de onde o visitante veio) */
        if (!referrer) return 'Direto';
        var host = '';
        try { host = new URL(referrer).hostname.replace(/^www\./, ''); } catch (e) {}
        if (!host) return 'Direto';
        if (host === location.hostname) return 'Interno';
        if (/google\.|bing\.|yahoo\.|duckduckgo\.|ecosia\./.test(host)) return 'Busca orgânica';
        if (/instagram|facebook|fb\.com|fb\.me|t\.co|twitter|x\.com|tiktok|youtube|youtu\.be|linkedin|pinterest|whatsapp|telegram/.test(host)) return 'Social';
        return 'Referência';
    }
    var trafficSource = classifyTraffic();

    /* ============================================================
       4. DISPOSITIVO
       ============================================================ */
    function deviceType() {
        var w = window.innerWidth || document.documentElement.clientWidth || 0;
        if (w > 0 && w < 768)  return 'mobile';
        if (w >= 768 && w < 1024) return 'tablet';
        return 'desktop';
    }

    /* ============================================================
       5. ENVIO DE EVENTOS
       ============================================================ */
    function currentUserId() {
        try {
            if (window.Auth && typeof Auth.currentUser === 'function') {
                var u = Auth.currentUser();
                return u && u.id ? u.id : null;
            }
        } catch (e) {}
        return null;
    }

    function track(eventType, extra) {
        touchSession();
        var row = {
            event_type:     eventType,
            visitor_id:     visitorId,
            session_id:     sessionId,
            user_id:        currentUserId(),
            page:           location.pathname.slice(0, 300),
            page_title:     (document.title || '').slice(0, 200) || null,
            referrer:       referrer ? referrer.slice(0, 500) : null,
            traffic_source: trafficSource,
            utm_source:     utm.source,
            utm_medium:     utm.medium,
            utm_campaign:   utm.campaign,
            device:         deviceType()
        };
        if (extra) {
            for (var k in extra) {
                if (Object.prototype.hasOwnProperty.call(extra, k)) row[k] = extra[k];
            }
        }
        /* insere sem travar a página; erros só aparecem no console em modo debug */
        supabase.from('analytics_events').insert(row).then(function (res) {
            if (res && res.error) console.debug('[Analytics]', res.error.message);
        }, function () { /* falha de rede ignorada */ });
    }

    /* ============================================================
       6. PAGE VIEW (com proteção contra duplicação)
       ------------------------------------------------------------
       Evita contar a mesma página 2x num intervalo curto (recargas
       acidentais, restauração de cache do navegador, etc.).
       ============================================================ */
    function registerPageView() {
        var nowMs = Date.now();
        var dup = false;
        try {
            var lastPath = sessionStorage.getItem('ag_pv_path');
            var lastTime = Number(sessionStorage.getItem('ag_pv_time') || 0);
            if (lastPath === location.pathname && (nowMs - lastTime) < 3000) dup = true;
            sessionStorage.setItem('ag_pv_path', location.pathname);
            sessionStorage.setItem('ag_pv_time', String(nowMs));
        } catch (e) {}
        if (dup) return;

        if (isNewSession) track('session_start');
        track('page_view');

        /* página de checkout conta como início de checkout */
        if (/checkout/i.test(location.pathname)) track('begin_checkout');
    }

    /* ============================================================
       7. PRODUCT VIEW — card de produto visível na tela
       ------------------------------------------------------------
       Usa IntersectionObserver: dispara quando o card entra na
       área visível. Cada produto conta no máximo 1x por sessão.
       ============================================================ */
    var viewedProducts = {};
    try {
        var raw = sessionStorage.getItem('ag_viewed');
        if (raw) viewedProducts = JSON.parse(raw) || {};
    } catch (e) {}

    function markProductViewed(id) {
        viewedProducts[id] = 1;
        try { sessionStorage.setItem('ag_viewed', JSON.stringify(viewedProducts)); } catch (e) {}
    }

    function trackProductView(productId, productName) {
        if (!productId) return;
        productId = String(productId).slice(0, 80);
        if (viewedProducts[productId]) return;   /* já contado nesta sessão */
        markProductViewed(productId);
        track('product_view', {
            product_id:   productId,
            product_name: productName ? String(productName).slice(0, 160) : null
        });
    }

    function setupProductObserver() {
        if (!('IntersectionObserver' in window)) return;
        /* cards de produto do site (cafes.html e afins) */
        var cards = document.querySelectorAll(
            '.product-card-lg, .product-card, .coffee-card, [data-product-id]'
        );
        if (!cards.length) return;

        var obs = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                var el = entry.target;
                var id = el.getAttribute('data-product-id') || el.id ||
                         (el.querySelector('[data-id]') &&
                          el.querySelector('[data-id]').getAttribute('data-id'));
                var nameEl = el.querySelector('h2, h3, h4, .product-title, .product-name');
                var name = nameEl ? nameEl.textContent.trim() : null;
                if (id) trackProductView(id, name);
                obs.unobserve(el);
            });
        }, { threshold: 0.5 });   /* 50% do card visível */

        cards.forEach(function (c) { obs.observe(c); });
    }

    /* ============================================================
       8. ADD TO CART — intercepta o carrinho compartilhado
       ------------------------------------------------------------
       Como o analytics.js carrega DEPOIS do cart.js, conseguimos
       "embrulhar" Cart.add para registrar o evento sem alterar
       o cart.js.
       ============================================================ */
    function setupCartTracking() {
        if (!window.Cart || typeof Cart.add !== 'function' || Cart.__agTracked) return;
        var originalAdd = Cart.add.bind(Cart);
        Cart.add = function (product) {
            originalAdd(product);
            try {
                track('add_to_cart', {
                    product_id:   product && product.id   ? String(product.id).slice(0, 80)    : null,
                    product_name: product && product.name ? String(product.name).slice(0, 160) : null,
                    value:        product && product.price != null ? Number(product.price)     : null
                });
            } catch (e) {}
        };
        Cart.__agTracked = true;
    }

    /* ============================================================
       9. INICIALIZAÇÃO
       ============================================================ */
    registerPageView();                         /* dispara o quanto antes */
    setupCartTracking();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', setupProductObserver);
    } else {
        setupProductObserver();
    }

    /* mantém a sessão "viva" enquanto o usuário interage / fecha a aba */
    document.addEventListener('visibilitychange', touchSession);
    window.addEventListener('pagehide', touchSession);

    /* ============================================================
       10. API PÚBLICA
       ------------------------------------------------------------
       Outras páginas podem registrar eventos manualmente, ex.:
         Analytics.track('purchase', { value: 199.9 });
       ============================================================ */
    window.Analytics = {
        track:            track,
        trackProductView: trackProductView,
        visitorId:        visitorId,
        sessionId:        sessionId
    };
})();
