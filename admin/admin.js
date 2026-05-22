/* ============================================================
   Aroma & Grão — Admin Panel: lógica compartilhada
   ------------------------------------------------------------
   Carregado por TODAS as páginas do admin.
   Depende de: ../supabase-client.js  ../auth.js
   ============================================================ */
(function () {
    'use strict';

    /* Esconde a página imediatamente para evitar "piscar" */
    document.documentElement.style.visibility = 'hidden';

    const supabase = window.supabaseClient || null;

    /* ============================================================
       Proteção de rota — verifica se o usuário é admin
       ============================================================ */
    async function protectAdmin() {
        if (!supabase) {
            console.error('[Admin] supabaseClient não encontrado.');
            document.documentElement.style.visibility = '';
            return;
        }

        /* Espera a sessão do Supabase ser restaurada */
        await Auth.ready;
        const user = Auth.currentUser();

        if (!user) {
            location.replace('../login.html?redirect=' +
                encodeURIComponent('admin/index.html'));
            return;
        }

        /* Consulta o role no banco — nunca confia só no cliente */
        const { data, error } = await supabase
            .from('profiles')
            .select('role, name')
            .eq('id', user.id)
            .single();

        if (error || !data || data.role !== 'admin') {
            location.replace('../index.html');
            return;
        }

        window._adminUser = { ...user, role: data.role, name: data.name || user.email };
        document.documentElement.style.visibility = '';
        document.dispatchEvent(new CustomEvent('admin:ready', { detail: window._adminUser }));

        /* Vigilia contínua — se a sessão mudar (logout ou troca de conta),
           revalida o role imediatamente sem esperar o usuário atualizar a página. */
        document.addEventListener('auth:change', async (e) => {
            const changedUser = e.detail;
            if (!changedUser) {
                location.replace('../login.html?redirect=' +
                    encodeURIComponent('admin/index.html'));
                return;
            }
            /* Conta diferente da que abriu o painel → revalida o role */
            if (changedUser.id !== window._adminUser.id) {
                const { data: d } = await supabase
                    .from('profiles').select('role').eq('id', changedUser.id).single();
                if (!d || d.role !== 'admin') location.replace('../index.html');
                else window._adminUser = { ...changedUser, role: d.role };
            }
        });

        document.addEventListener('auth:signout', () => {
            location.replace('../login.html?redirect=' +
                encodeURIComponent('admin/index.html'));
        });
    }

    /* ============================================================
       Formatadores
       ============================================================ */
    function fmtBRL(v) {
        const n = Number(v) || 0;
        return 'R ' + n.toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function fmtDate(d, opts) {
        if (!d) return '—';
        try {
            return new Date(d).toLocaleDateString('pt-BR',
                opts || { day: '2-digit', month: '2-digit', year: 'numeric' });
        } catch { return '—'; }
    }

    function fmtDateShort(d) {
        return fmtDate(d, { day: '2-digit', month: 'short' });
    }

    /* ============================================================
       Badge de status para pedidos
       ============================================================ */
    const STATUS_BADGE = {
        'Confirmado':   'badge-green',
        'Em preparo':   'badge-yellow',
        'Enviado':      'badge-blue',
        'Entregue':     'badge-purple',
        'Cancelado':    'badge-red',
        'Assinatura':   'badge-gold'
    };

    function statusBadge(status) {
        const s = status || 'Confirmado';
        const cls = STATUS_BADGE[s] || 'badge-gray';
        return `<span class="badge ${cls}">${esc(s)}</span>`;
    }

    /* XSS escape */
    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/[&<>"']/g, c => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;',
                '"': '&quot;', "'": '&#39;'
            }[c]));
    }

    /* ============================================================
       Busca de dados — Admin acessa todos os registros via RLS
       ============================================================ */
    async function fetchAllOrders() {
        if (!supabase) return [];
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) { console.error('[Admin] orders:', error.message); return []; }
        return (data || []).map(row => ({
            _id:        row.id,
            _userId:    row.user_id,
            _createdAt: row.created_at,
            _raw:       row,
            ...(row.order_data || {})
        }));
    }

    async function fetchAllProfiles() {
        if (!supabase) return [];
        const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) { console.error('[Admin] profiles:', error.message); return []; }
        return data || [];
    }

    async function fetchMarketingSpend() {
        if (!supabase) return [];
        const { data, error } = await supabase
            .from('marketing_spend')
            .select('*')
            .order('spend_date', { ascending: false });
        if (error) {
            if (error.code === '42P01') return []; /* tabela ainda não existe */
            console.error('[Admin] marketing_spend:', error.message);
            return [];
        }
        return data || [];
    }

    async function updateOrderStatus(supabaseId, rawOrderData, newStatus) {
        if (!supabase) return false;
        const updated = { ...rawOrderData.order_data, status: newStatus };
        const { error } = await supabase
            .from('orders')
            .update({ order_data: updated })
            .eq('id', supabaseId);
        if (error) { console.error('[Admin] update order:', error.message); return false; }
        return true;
    }

    /* Eventos de analytics (visitantes). Aceita um Date de corte.
       Retorna [] em erro genérico, ou null se a tabela ainda não existe. */
    async function fetchAnalyticsEvents(sinceDate) {
        if (!supabase) return [];
        let q = supabase
            .from('analytics_events')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(20000);
        if (sinceDate) q = q.gte('created_at', new Date(sinceDate).toISOString());
        const { data, error } = await q;
        if (error) {
            if (error.code === '42P01') return null; /* tabela não criada ainda */
            console.error('[Admin] analytics_events:', error.message);
            return [];
        }
        return data || [];
    }

    async function addMarketingSpend(record) {
        if (!supabase) return false;
        const { error } = await supabase.from('marketing_spend').insert(record);
        if (error) { console.error('[Admin] add marketing_spend:', error.message); return false; }
        return true;
    }

    async function deleteMarketingSpend(id) {
        if (!supabase) return false;
        const { error } = await supabase.from('marketing_spend').delete().eq('id', id);
        if (error) { console.error('[Admin] delete marketing_spend:', error.message); return false; }
        return true;
    }

    /* ============================================================
       Sidebar: botão hamburger (mobile)
       ============================================================ */
    function setupSidebar() {
        const sidebar  = document.getElementById('adminSidebar');
        const overlay  = document.getElementById('adminOverlay');
        const menuBtn  = document.getElementById('adminMenuBtn');
        if (!sidebar) return;

        function open() {
            sidebar.classList.add('open');
            if (overlay) overlay.classList.add('open');
        }
        function close() {
            sidebar.classList.remove('open');
            if (overlay) overlay.classList.remove('open');
        }

        if (menuBtn)  menuBtn.addEventListener('click', open);
        if (overlay)  overlay.addEventListener('click', close);
    }

    /* Marca o link ativo na sidebar */
    function markActiveSidebarLink() {
        const current = location.pathname.split('/').pop() || 'index.html';
        document.querySelectorAll('.admin-nav-link').forEach(a => {
            const href = (a.getAttribute('href') || '').split('/').pop();
            a.classList.toggle('active', href === current);
        });
    }

    /* Preenche o avatar/nome do admin na topbar */
    function renderTopbarUser() {
        const nameEl   = document.getElementById('adminTopbarName');
        const avatarEl = document.getElementById('adminTopbarAvatar');
        if (!window._adminUser) return;
        const name = window._adminUser.name || window._adminUser.email || 'Admin';
        const initials = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
        if (nameEl)   nameEl.textContent = name.split(/\s+/)[0];
        if (avatarEl) avatarEl.textContent = initials;
    }

    /* Logout */
    function setupLogout() {
        document.querySelectorAll('[data-admin-logout]').forEach(btn => {
            btn.addEventListener('click', async () => {
                await Auth.logout();
                location.replace('../login.html');
            });
        });
    }

    /* ============================================================
       Exposição global
       ============================================================ */
    window.AdminData = {
        fetchAllOrders,
        fetchAllProfiles,
        fetchMarketingSpend,
        fetchAnalyticsEvents,
        updateOrderStatus,
        addMarketingSpend,
        deleteMarketingSpend
    };
    window.adminFmt = { brl: fmtBRL, date: fmtDate, dateShort: fmtDateShort };
    window.adminUtil = { esc, statusBadge, STATUS_BADGE };

    /* ============================================================
       Inicialização ao carregar o DOM
       ============================================================ */
    document.addEventListener('DOMContentLoaded', () => {
        setupSidebar();
        markActiveSidebarLink();
        setupLogout();
        document.addEventListener('admin:ready', renderTopbarUser);
    });

    /* Inicia a verificação de admin imediatamente */
    protectAdmin();
})();
