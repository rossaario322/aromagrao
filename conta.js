/* ============================================================
   Aroma & Grão — Account dashboard logic
   ============================================================ */

document.addEventListener('DOMContentLoaded', async () => {

    /* Espera a sessão do Supabase ser restaurada (assíncrono) e
       recarrega favoritos/pedidos do banco antes de renderizar. */
    await Auth.ready;
    await Auth.syncData();

    const user = Auth.currentUser();
    if (!user) { location.replace('login.html?redirect=conta.html'); return; }

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const initials = user.name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    const fmtBRL = (v) => (typeof formatBRL === 'function')
        ? formatBRL(v)
        : 'R$ ' + Number(v).toFixed(2).replace('.', ',');

    /* ---------- Profile ---------- */
    document.getElementById('profileAvatar').textContent = initials;
    document.getElementById('profileName').textContent = user.name;
    document.getElementById('profileEmail').textContent = user.email;
    document.getElementById('welcomeName').textContent = user.name.split(/\s+/)[0];

    /* ---------- Overview stats ---------- */
    const favorites = user.favorites || [];
    const orders = user.orders || [];

    document.getElementById('statFavorites').textContent = favorites.length;
    document.getElementById('statOrders').textContent = orders.length;
    document.getElementById('navFavCount').textContent = favorites.length;
    document.getElementById('navOrderCount').textContent = orders.length;

    const since = new Date(user.createdAt);
    document.getElementById('statSince').textContent = isNaN(since)
        ? '—'
        : since.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });

    /* ---------- Favorites ---------- */
    const favGrid = document.getElementById('favoritesGrid');
    const favEmpty = document.getElementById('favoritesEmpty');

    const renderFavorites = () => {
        const list = Auth.currentUser().favorites || [];
        document.getElementById('statFavorites').textContent = list.length;
        document.getElementById('navFavCount').textContent = list.length;

        if (!list.length) {
            favGrid.innerHTML = '';
            favEmpty.hidden = false;
            return;
        }
        favEmpty.hidden = true;
        favGrid.innerHTML = list.map(c => `
            <article class="fav-card" data-id="${esc(c.id)}">
                <div class="fav-card-img">
                    <img src="${esc(c.img)}" alt="${esc(c.name)}">
                </div>
                <div class="fav-card-body">
                    <h4>${esc(c.name)}</h4>
                    <span class="fav-card-price">${fmtBRL(c.price)}</span>
                    <div class="fav-card-actions">
                        <button class="btn btn-outline fav-add" data-id="${esc(c.id)}">
                            <i class="ph ph-shopping-cart-simple"></i> Adicionar
                        </button>
                        <button class="fav-remove" data-id="${esc(c.id)}" aria-label="Remover dos favoritos">
                            <i class="ph-fill ph-heart"></i>
                        </button>
                    </div>
                </div>
            </article>
        `).join('');
    };

    favGrid.addEventListener('click', (e) => {
        const addBtn = e.target.closest('.fav-add');
        const removeBtn = e.target.closest('.fav-remove');

        if (addBtn) {
            const coffee = (Auth.currentUser().favorites || []).find(f => f.id === addBtn.dataset.id);
            if (coffee && typeof Cart !== 'undefined') {
                Cart.add({ id: coffee.id, name: coffee.name, price: coffee.price, img: coffee.img });
                addBtn.innerHTML = '<i class="ph ph-check"></i> Adicionado';
                addBtn.classList.add('added');
                setTimeout(() => {
                    addBtn.innerHTML = '<i class="ph ph-shopping-cart-simple"></i> Adicionar';
                    addBtn.classList.remove('added');
                }, 1200);
            }
        }

        if (removeBtn) {
            Auth.removeFavorite(removeBtn.dataset.id);
            renderFavorites();
        }
    });

    /* ---------- Orders ---------- */
    const ordersList = document.getElementById('ordersList');
    const ordersEmpty = document.getElementById('ordersEmpty');

    const renderOrders = () => {
        if (!orders.length) {
            ordersList.innerHTML = '';
            ordersEmpty.hidden = false;
            return;
        }
        ordersEmpty.hidden = true;
        ordersList.innerHTML = orders.map(o => {
            const date = new Date(o.date);
            const dateStr = isNaN(date) ? '' :
                date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
            const items = (o.items || []).map(it =>
                `<li><span>${esc(it.qty)}× ${esc(it.name)}</span><span>${fmtBRL(it.price * it.qty)}</span></li>`
            ).join('');
            const totalStr = typeof o.total === 'number' ? fmtBRL(o.total) : esc(o.total || '');
            return `
                <article class="order-card">
                    <div class="order-card-head">
                        <div>
                            <span class="order-id">${esc(o.id)}</span>
                            <span class="order-date">${esc(dateStr)}</span>
                        </div>
                        <span class="order-status">${esc(o.status || 'Confirmado')}</span>
                    </div>
                    <div class="order-card-body">
                        <span class="order-type"><i class="ph ph-${o.type === 'Assinatura' ? 'crown-simple' : 'shopping-bag'}"></i> ${esc(o.type || 'Compra')}</span>
                        ${items ? `<ul class="order-items">${items}</ul>` : ''}
                        ${o.note ? `<p class="order-note">${esc(o.note)}</p>` : ''}
                    </div>
                    <div class="order-card-foot">
                        <span>Total</span>
                        <strong>${totalStr}</strong>
                    </div>
                </article>
            `;
        }).join('');
    };

    /* ---------- Tab switching ---------- */
    const navBtns = document.querySelectorAll('.account-nav-btn');
    const tabs = document.querySelectorAll('.account-tab');

    const openTab = (name) => {
        tabs.forEach(t => { t.hidden = t.dataset.tab !== name; });
        navBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === name));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    navBtns.forEach(btn => btn.addEventListener('click', () => openTab(btn.dataset.tab)));

    /* Open tab from URL hash (#favoritos / #pedidos) */
    const hash = location.hash.replace('#', '');
    if (hash === 'favoritos' || hash === 'pedidos') openTab(hash);

    /* ---------- Botão Admin (visível só para admins) ---------- */
    const adminBtn = document.getElementById('adminAccessBtn');
    if (adminBtn && window.supabaseClient) {
        window.supabaseClient
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single()
            .then(({ data }) => {
                if (data && data.role === 'admin') adminBtn.hidden = false;
            });
    }

    /* ---------- Logout ---------- */
    document.getElementById('logoutBtn').addEventListener('click', () => {
        Auth.logout();
        location.href = 'index.html';
    });

    /* Initial render */
    renderFavorites();
    renderOrders();
});
