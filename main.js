/* ============================================================
   Aroma & Grão — Shared page script
   Works on: index.html, cafes.html, sobre.html
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {

    /* ---------- Header scroll + progress bar ---------- */
    const header = document.getElementById('header');
    const scrollProgress = document.getElementById('scrollProgress');

    const onScroll = () => {
        const y = window.scrollY;
        if (header) header.classList.toggle('scrolled', y > 50);

        if (scrollProgress) {
            const docH = document.documentElement.scrollHeight - window.innerHeight;
            scrollProgress.style.width = (docH > 0 ? (y / docH) * 100 : 0) + '%';
        }

        if (backTop) backTop.classList.toggle('show', y > 600);
    };

    /* ---------- Back to top button ---------- */
    const backTop = document.createElement('button');
    backTop.className = 'back-to-top';
    backTop.setAttribute('aria-label', 'Voltar ao topo');
    backTop.innerHTML = '<i class="ph ph-arrow-up"></i>';
    backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    document.body.appendChild(backTop);

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* ---------- Mobile menu ---------- */
    const mobileBtn = document.getElementById('mobileMenuBtn');
    const nav = document.getElementById('nav');

    if (mobileBtn && nav) {
        mobileBtn.addEventListener('click', () => {
            const open = nav.classList.toggle('open');
            mobileBtn.setAttribute('aria-expanded', String(open));
            mobileBtn.innerHTML = open ? '<i class="ph ph-x"></i>' : '<i class="ph ph-list"></i>';
        });
        nav.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                nav.classList.remove('open');
                mobileBtn.setAttribute('aria-expanded', 'false');
                mobileBtn.innerHTML = '<i class="ph ph-list"></i>';
            });
        });
    }

    /* ---------- Scroll reveal ---------- */
    const revealEls = document.querySelectorAll('[data-reveal]');
    if ('IntersectionObserver' in window && revealEls.length) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('revealed');
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0.13, rootMargin: '0px 0px -60px 0px' });
        revealEls.forEach(el => io.observe(el));
    } else {
        revealEls.forEach(el => el.classList.add('revealed'));
    }

    /* ---------- Stats counter animation ---------- */
    const statsNums = document.querySelectorAll('[data-count-to]');
    if (statsNums.length && 'IntersectionObserver' in window) {
        const easeOut = t => 1 - Math.pow(1 - t, 3);
        const statsObs = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                const to = parseInt(el.dataset.countTo, 10);
                const suffix = el.dataset.suffix || '';
                const dur = 1600;
                const startTime = performance.now();
                const tick = now => {
                    const p = Math.min((now - startTime) / dur, 1);
                    el.textContent = Math.floor(to * easeOut(p)) + suffix;
                    if (p < 1) requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
                statsObs.unobserve(el);
            });
        }, { threshold: 0.5 });
        statsNums.forEach(el => statsObs.observe(el));
    }

    /* ---------- Ripple effect ---------- */
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn');
        if (!btn) return;
        const circle = document.createElement('span');
        circle.className = 'ripple';
        const rect = btn.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        circle.style.width = circle.style.height = size + 'px';
        circle.style.left = (e.clientX - rect.left - size / 2) + 'px';
        circle.style.top = (e.clientY - rect.top - size / 2) + 'px';
        btn.appendChild(circle);
        circle.addEventListener('animationend', () => circle.remove());
    });

    /* ---------- Toast notifications ---------- */
    function showToast(msg, type) {
        let t = document.getElementById('toast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'toast';
            document.body.appendChild(t);
        }
        t.textContent = msg;
        t.className = 'toast show' + (type ? ' ' + type : '');
        clearTimeout(t._timer);
        t._timer = setTimeout(() => { t.className = 'toast'; }, 2800);
    }

    /* ---------- Header account UI ---------- */
    function renderAccount() {
        const area = document.getElementById('accountArea');
        if (!area || typeof Auth === 'undefined') return;

        const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const user = Auth.currentUser();

        if (!user) {
            area.innerHTML = '<a href="login.html" class="account-btn" aria-label="Entrar na conta"><i class="ph ph-user"></i></a>';
            return;
        }

        const initials = user.name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
        area.innerHTML = `
            <div class="account-menu">
                <button class="account-avatar" id="accountAvatar" aria-label="Minha conta" aria-expanded="false">${esc(initials)}</button>
                <div class="account-dropdown" id="accountDropdown">
                    <div class="account-dropdown-head">
                        <span class="account-dd-avatar">${esc(initials)}</span>
                        <div>
                            <strong>${esc(user.name)}</strong>
                            <span>${esc(user.email)}</span>
                        </div>
                    </div>
                    <a href="conta.html"><i class="ph ph-squares-four"></i> Minha Conta</a>
                    <a href="conta.html#favoritos"><i class="ph ph-heart"></i> Meus Favoritos</a>
                    <a href="conta.html#pedidos"><i class="ph ph-receipt"></i> Meus Pedidos</a>
                    <button class="account-logout" id="accountLogout"><i class="ph ph-sign-out"></i> Sair da conta</button>
                </div>
            </div>`;

        const avatar = area.querySelector('#accountAvatar');
        const dd = area.querySelector('#accountDropdown');
        avatar.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = dd.classList.toggle('open');
            avatar.setAttribute('aria-expanded', String(open));
        });
        document.addEventListener('click', (e) => {
            if (!area.contains(e.target)) dd.classList.remove('open');
        });
        area.querySelector('#accountLogout').addEventListener('click', () => {
            Auth.logout();
            showToast('Você saiu da sua conta', 'success');
            setTimeout(() => { location.href = 'index.html'; }, 700);
        });
    }
    renderAccount();
    /* Re-renderiza o cabeçalho quando a sessão do Supabase é
       restaurada/alterada (a verificação inicial é assíncrona). */
    document.addEventListener('auth:change', renderAccount);

    /* ---------- Favorite buttons on product cards ---------- */
    function setupFavorites() {
        if (typeof Auth === 'undefined') return;
        document.querySelectorAll('.add-to-cart').forEach(addBtn => {
            const card = addBtn.closest('.product-card, .product-card-lg');
            if (!card) return;
            const wrap = card.querySelector('.product-img-wrapper, .card-img-zone');
            if (!wrap || wrap.querySelector('.fav-btn')) return;
            if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';

            const id = addBtn.dataset.id;
            const favBtn = document.createElement('button');
            favBtn.className = 'fav-btn';
            favBtn.setAttribute('aria-label', 'Salvar nos favoritos');

            const setIcon = (active) => {
                favBtn.classList.toggle('active', active);
                favBtn.innerHTML = active ? '<i class="ph-fill ph-heart"></i>' : '<i class="ph ph-heart"></i>';
            };
            setIcon(Auth.isFavorite(id));

            favBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!Auth.isLoggedIn()) {
                    showToast('Entre na sua conta para salvar favoritos', 'info');
                    setTimeout(() => { location.href = 'login.html'; }, 1300);
                    return;
                }
                Auth.toggleFavorite({
                    id,
                    name: addBtn.dataset.name,
                    price: parseFloat(addBtn.dataset.price),
                    img: addBtn.dataset.img
                });
                const nowFav = Auth.isFavorite(id);
                setIcon(nowFav);
                showToast(nowFav ? 'Adicionado aos favoritos ♥' : 'Removido dos favoritos', nowFav ? 'success' : '');
            });

            wrap.appendChild(favBtn);
        });
    }
    setupFavorites();

    /* ---------- FAQ accordion ---------- */
    const faqList = document.getElementById('faqList');
    if (faqList) {
        faqList.addEventListener('click', e => {
            const btn = e.target.closest('.faq-question');
            if (!btn) return;
            const item = btn.closest('.faq-item');
            const answer = item.querySelector('.faq-answer');
            const icon = btn.querySelector('.faq-icon');
            const isOpen = !answer.hidden;

            faqList.querySelectorAll('.faq-item').forEach(el => {
                el.querySelector('.faq-answer').hidden = true;
                el.querySelector('.faq-icon').classList.replace('ph-minus', 'ph-plus');
                el.classList.remove('open');
                el.querySelector('.faq-question').setAttribute('aria-expanded', 'false');
            });

            if (!isOpen) {
                answer.hidden = false;
                btn.setAttribute('aria-expanded', 'true');
                if (icon.classList.contains('ph-plus')) icon.classList.replace('ph-plus', 'ph-minus');
                item.classList.add('open');
            }
        });
    }

    /* ---------- Catalog filter tabs ---------- */
    const filterTabs = document.querySelectorAll('.filter-tab');
    const catalogCards = document.querySelectorAll('[data-roast]');
    if (filterTabs.length && catalogCards.length) {
        filterTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                filterTabs.forEach(t => {
                    t.classList.remove('active');
                    t.setAttribute('aria-selected', 'false');
                });
                tab.classList.add('active');
                tab.setAttribute('aria-selected', 'true');
                const filter = tab.dataset.filter;
                catalogCards.forEach(card => {
                    const show = filter === 'all' || card.dataset.roast === filter;
                    card.style.display = show ? '' : 'none';
                    if (show) card.classList.add('revealed');
                });
            });
        });
    }

    /* ---------- Video player ---------- */
    const videoPlay = document.getElementById('videoPlay');
    const videoFrame = document.getElementById('videoFrame');
    const storyVideo = document.getElementById('storyVideo');
    if (videoPlay && videoFrame && storyVideo) {
        videoPlay.addEventListener('click', () => {
            const playPromise = storyVideo.play();
            if (playPromise && typeof playPromise.then === 'function') {
                playPromise.then(() => {
                    storyVideo.controls = true;
                    videoFrame.classList.add('playing');
                }).catch(() => {
                    videoFrame.classList.add('no-video');
                });
            }
        });
    }

    /* ============================================================
       Cart (only on pages with the cart drawer)
       ============================================================ */
    const cartBtn = document.getElementById('cartBtn');
    const cartDrawer = document.getElementById('cartDrawer');
    const cartCount = document.getElementById('cartCount');
    const cartBody = document.getElementById('cartBody');
    const cartSubtotal = document.getElementById('cartSubtotal');
    const cartShippingNote = document.getElementById('cartShippingNote');

    if (cartBtn && cartDrawer) {
        const openCart = () => {
            cartDrawer.classList.add('open');
            cartDrawer.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        };
        const closeCart = () => {
            cartDrawer.classList.remove('open');
            cartDrawer.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
        };

        cartBtn.addEventListener('click', openCart);
        cartDrawer.querySelectorAll('[data-cart-close]').forEach(el => el.addEventListener('click', closeCart));
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && cartDrawer.classList.contains('open')) closeCart();
        });

        /* ===== PORTÃO DE AUTENTICAÇÃO — "Ir para o Checkout" =====
           O botão de checkout do carrinho só leva ao pagamento se
           houver uma sessão de usuário ativa. */
        const checkoutLink = cartDrawer.querySelector('.cart-checkout');
        if (checkoutLink) {
            checkoutLink.addEventListener('click', (e) => {
                /* VERIFICAÇÃO DA SESSÃO do usuário (função de login existente) */
                if (typeof Auth !== 'undefined' && !Auth.isLoggedIn()) {
                    e.preventDefault();   // bloqueia a navegação direta ao checkout
                    /* REDIRECIONAMENTO para a tela de login, com retorno ao checkout */
                    location.href = 'login.html?redirect=checkout.html';
                }
                /* Usuário logado: o link segue normalmente para checkout.html */
            });
        }

        const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

        const renderCart = () => {
            const items = Cart.get();
            cartCount.textContent = Cart.count();
            cartDrawer.classList.toggle('is-empty', items.length === 0);

            cartBody.innerHTML = items.map(item => `
                <div class="cart-item" data-id="${esc(item.id)}">
                    <img src="${esc(item.img)}" alt="${esc(item.name)}" class="cart-item-img">
                    <div class="cart-item-info">
                        <h4>${esc(item.name)}</h4>
                        <span class="cart-item-price">${formatBRL(item.price)} / un.</span>
                        <div class="cart-item-controls">
                            <button class="qty-btn" data-action="dec" aria-label="Diminuir">&minus;</button>
                            <span class="qty">${esc(item.qty)}</span>
                            <button class="qty-btn" data-action="inc" aria-label="Aumentar">+</button>
                        </div>
                    </div>
                    <div class="cart-item-end">
                        <button class="cart-item-remove" data-action="remove" aria-label="Remover ${item.name}">
                            <i class="ph ph-trash"></i>
                        </button>
                        <span class="cart-item-total">${formatBRL(item.price * item.qty)}</span>
                    </div>
                </div>
            `).join('');

            const subtotal = Cart.subtotal();
            cartSubtotal.textContent = formatBRL(subtotal);

            if (subtotal >= FREE_SHIPPING_THRESHOLD) {
                cartShippingNote.textContent = 'Parabéns! Você ganhou frete grátis.';
                cartShippingNote.classList.add('free');
            } else {
                const missing = FREE_SHIPPING_THRESHOLD - subtotal;
                cartShippingNote.textContent = `Faltam ${formatBRL(missing)} para o frete grátis.`;
                cartShippingNote.classList.remove('free');
            }
        };

        const bumpCount = () => {
            cartCount.classList.remove('bump');
            void cartCount.offsetWidth;
            cartCount.classList.add('bump');
        };

        cartBody.addEventListener('click', e => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;
            const id = btn.closest('.cart-item').dataset.id;
            const item = Cart.get().find(i => i.id === id);
            if (!item) return;
            const action = btn.dataset.action;
            if (action === 'inc') Cart.setQty(id, item.qty + 1);
            if (action === 'dec') Cart.setQty(id, item.qty - 1);
            if (action === 'remove') Cart.remove(id);
        });

        document.querySelectorAll('.add-to-cart').forEach(btn => {
            btn.addEventListener('click', () => {
                /* ===== PORTÃO DE AUTENTICAÇÃO — "Adicionar ao carrinho" =====
                   VERIFICAÇÃO DA SESSÃO: confere se há usuário autenticado
                   antes de permitir a compra. Sem login, o item NÃO é
                   adicionado e o usuário é enviado à tela de login. */
                if (typeof Auth !== 'undefined' && !Auth.isLoggedIn()) {
                    showToast('Entre na sua conta para comprar', 'info');
                    /* Guarda a página atual (produto) para retorno após o login */
                    const back = location.pathname.split('/').pop() + location.search;
                    /* REDIRECIONAMENTO para o login com retorno automático */
                    setTimeout(() => {
                        location.href = 'login.html?redirect=' + encodeURIComponent(back);
                    }, 1100);
                    return;   // interrompe: nada é adicionado sem autenticação
                }

                Cart.add({
                    id: btn.dataset.id,
                    name: btn.dataset.name,
                    price: parseFloat(btn.dataset.price),
                    img: btn.dataset.img
                });
                bumpCount();
                if (btn.dataset.busy === '1') return;
                btn.dataset.busy = '1';
                const original = btn.innerHTML;
                btn.classList.add('added');
                btn.innerHTML = 'Adicionado <i class="ph ph-check"></i>';
                setTimeout(() => {
                    btn.classList.remove('added');
                    btn.innerHTML = original;
                    btn.dataset.busy = '0';
                }, 1000);
            });
        });

        document.addEventListener('cart:change', renderCart);
        window.addEventListener('storage', e => {
            if (e.key === CART_KEY) renderCart();
        });
        renderCart();
    } else if (cartCount && typeof Cart !== 'undefined') {
        cartCount.textContent = Cart.count();
    }

    /* ============================================================
       Newsletter — decorated welcome email modal
       ============================================================ */
    const newsletterForms = document.querySelectorAll('.newsletter-form');

    if (newsletterForms.length) {
        /* Build the modal once */
        const modal = document.createElement('div');
        modal.className = 'email-modal';
        modal.id = 'emailModal';
        modal.setAttribute('aria-hidden', 'true');
        modal.innerHTML = `
            <div class="email-modal-overlay" data-email-close></div>
            <div class="email-modal-dialog" role="dialog" aria-modal="true" aria-label="E-mail de boas-vindas">
                <button class="email-modal-close" data-email-close aria-label="Fechar"><i class="ph ph-x"></i></button>
                <div class="email-card">
                    <div class="email-head">
                        <span class="email-logo">
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <ellipse cx="12" cy="12" rx="7" ry="10.2" transform="rotate(33 12 12)" fill="#D4A373"/>
                                <path d="M9 4.4C12 8 12 16 15 19.6" stroke="#1A1110" stroke-width="1.7" fill="none" stroke-linecap="round"/>
                            </svg>
                            Aroma &amp; Grão
                        </span>
                        <span class="email-head-sub">Cafés Especiais Artesanais</span>
                    </div>
                    <div class="email-hero">
                        <span class="email-eyebrow">Bem-vindo à família</span>
                        <h3>Sua jornada pelo café especial começa agora</h3>
                    </div>
                    <div class="email-body">
                        <p class="email-greeting">Olá, que bom ter você aqui! ✨</p>
                        <p>Você acaba de entrar para um grupo seleto de apreciadores que acreditam que um bom dia merece uma xícara extraordinária. A partir de agora, o melhor do café brasileiro vai chegar até a sua caixa de entrada.</p>
                        <div class="email-gift">
                            <span class="email-gift-label">Seu presente de boas-vindas</span>
                            <span class="email-gift-value">15% OFF</span>
                            <span class="email-gift-desc">na sua primeira compra</span>
                            <br>
                            <button type="button" class="email-coupon" id="emailCoupon">
                                <span>BEMVINDO15</span> <i class="ph ph-copy"></i>
                            </button>
                        </div>
                        <p class="email-expect-title">O que você vai receber:</p>
                        <ul class="email-perks">
                            <li><i class="ph ph-package"></i> Novos lotes e microlotes em primeira mão</li>
                            <li><i class="ph ph-coffee"></i> Dicas de preparo dos nossos baristas campeões</li>
                            <li><i class="ph ph-tag"></i> Ofertas exclusivas só para assinantes da newsletter</li>
                        </ul>
                        <a href="cafes.html" class="btn btn-primary email-cta">Explorar os Cafés <i class="ph ph-arrow-right"></i></a>
                    </div>
                    <div class="email-foot">
                        <div class="email-social">
                            <a href="#" aria-label="Instagram"><i class="ph ph-instagram-logo"></i></a>
                            <a href="#" aria-label="Facebook"><i class="ph ph-facebook-logo"></i></a>
                            <a href="#" aria-label="Twitter"><i class="ph ph-twitter-logo"></i></a>
                        </div>
                        <p class="email-sent">Enviado para <strong id="emailSentTo">você</strong></p>
                        <p class="email-addr">Aroma &amp; Grão · Rua do Café, 2016 · Belo Horizonte, MG</p>
                    </div>
                </div>
                <p class="email-confirm"><i class="ph ph-check-circle"></i> E-mail de boas-vindas enviado com sucesso!</p>
            </div>
        `;
        document.body.appendChild(modal);

        const emailSentTo = modal.querySelector('#emailSentTo');
        const emailCoupon = modal.querySelector('#emailCoupon');

        const openModal = (email) => {
            emailSentTo.textContent = email;
            modal.classList.add('open');
            modal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        };
        const closeModal = () => {
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
        };

        modal.querySelectorAll('[data-email-close]').forEach(el => el.addEventListener('click', closeModal));
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
        });

        /* Copy coupon code */
        emailCoupon.addEventListener('click', () => {
            const done = () => {
                emailCoupon.classList.add('copied');
                emailCoupon.querySelector('span').textContent = 'Copiado!';
                setTimeout(() => {
                    emailCoupon.classList.remove('copied');
                    emailCoupon.querySelector('span').textContent = 'BEMVINDO15';
                }, 1800);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText('BEMVINDO15').then(done).catch(done);
            } else {
                done();
            }
        });

        /* Hook every newsletter form */
        newsletterForms.forEach(form => {
            form.addEventListener('submit', e => {
                e.preventDefault();
                const input = form.querySelector('input');
                const btn = form.querySelector('button');
                if (!input || !input.value || !input.checkValidity()) {
                    if (input) input.reportValidity();
                    return;
                }
                const email = input.value.trim();
                const originalBtn = btn.innerHTML;
                btn.disabled = true;
                btn.innerHTML = 'Enviando...';

                setTimeout(() => {
                    openModal(email);
                    input.value = '';
                    btn.disabled = false;
                    btn.innerHTML = originalBtn;
                }, 650);
            });
        });
    }
});
