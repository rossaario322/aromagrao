/* ============================================================
   Aroma & Grão — Checkout page logic
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {

    const grid = document.getElementById('checkoutGrid');
    const emptyState = document.getElementById('checkoutEmpty');
    const successState = document.getElementById('checkoutSuccess');
    const title = document.querySelector('.checkout-title');

    const summaryItems = document.getElementById('summaryItems');
    const summarySubtotal = document.getElementById('summarySubtotal');
    const summaryShipping = document.getElementById('summaryShipping');
    const summaryTotal = document.getElementById('summaryTotal');

    const form = document.getElementById('checkoutForm');
    const submitBtn = document.getElementById('submitBtn');

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /* ---------- Coupon elements ---------- */
    const couponToggle    = document.getElementById('couponToggle');
    const couponEntry     = document.getElementById('couponEntry');
    const couponField     = document.getElementById('couponField');
    const couponInput     = document.getElementById('couponInput');
    const couponBtn       = document.getElementById('couponBtn');
    const couponFeedback  = document.getElementById('couponFeedback');
    const couponApplied   = document.getElementById('couponApplied');
    const couponSavings   = document.getElementById('couponSavings');
    const appliedCodeEl   = document.getElementById('appliedCode');
    const savingsValueEl  = document.getElementById('savingsValue');
    const discountRow     = document.getElementById('summaryDiscountRow');
    const discountTag     = document.getElementById('discountTag');
    const summaryDiscount = document.getElementById('summaryDiscount');

    /* ---------- Available coupons ----------
       Os códigos NÃO são exibidos na interface — são validados apenas
       quando o usuário digita e aplica. O cupom oficial divulgado pela
       loja é o BEMVINDO15 (15% OFF na primeira compra).
       type 'percent' → desconto percentual sobre o subtotal
       type 'fixed'   → desconto em valor fixo (R$)                     */
    const COUPONS = {
        BEMVINDO15: { type: 'percent', value: 15, label: '15% OFF' },
        AROMA10:    { type: 'percent', value: 10, label: '10% OFF' },
        CAFE20:     { type: 'percent', value: 20, label: '20% OFF' }
    };

    let appliedCoupon = null;   // { code, type, value, label }
    let lastTotal = 0;          // valor anterior — usado na animação do total

    /* ---------- Ripple effect on buttons ---------- */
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

    /* ---------- Coupon helpers ---------- */

    /* Desconto aplicável a um dado subtotal (nunca maior que o subtotal). */
    const discountFor = (subtotal) => {
        if (!appliedCoupon) return 0;
        const raw = appliedCoupon.type === 'percent'
            ? subtotal * appliedCoupon.value / 100
            : appliedCoupon.value;
        /* Arredonda em centavos para o desconto exibido bater com o total. */
        return Math.round(Math.min(raw, subtotal) * 100) / 100;
    };

    /* Conta o valor de R$ de `from` até `to` com easing suave. */
    const animateCurrency = (el, from, to, duration = 750) => {
        if (from === to) { el.textContent = formatBRL(to); return; }
        const start = performance.now();
        const step = (now) => {
            const p = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - p, 3);   // easeOutCubic
            el.textContent = formatBRL(from + (to - from) * eased);
            if (p < 1) requestAnimationFrame(step);
            else el.textContent = formatBRL(to);
        };
        requestAnimationFrame(step);
    };

    const showFeedback = (msg, type) => {
        const icon = type === 'error' ? 'ph-warning-circle' : 'ph-check-circle';
        couponFeedback.className = 'coupon-feedback show ' + type;
        couponFeedback.innerHTML = `<i class="ph ${icon}"></i><span>${msg}</span>`;
    };
    const clearFeedback = () => {
        couponFeedback.className = 'coupon-feedback';
        couponFeedback.innerHTML = '';
    };
    const shakeField = () => {
        couponField.classList.remove('shake');
        void couponField.offsetWidth;            // reinicia a animação
        couponField.classList.add('shake');
    };

    /* Expande / recolhe o campo de cupom. */
    const setEntryOpen = (open) => {
        couponEntry.classList.toggle('open', open);
        couponToggle.setAttribute('aria-expanded', String(open));
        if (open) {
            setTimeout(() => couponInput.focus(), 240);
        } else {
            clearFeedback();
        }
    };

    /* ---------- Render order summary ---------- */
    const renderSummary = (animate = false) => {
        const items = Cart.get();

        if (items.length === 0) {
            grid.style.display = 'none';
            emptyState.classList.add('show');
            return;
        }

        summaryItems.innerHTML = items.map(item => `
            <div class="summary-item">
                <img src="${esc(item.img)}" alt="${esc(item.name)}" class="summary-item-img">
                <div class="summary-item-info">
                    <h4>${esc(item.name)}</h4>
                    <span>${esc(item.qty)} &times; ${formatBRL(item.price)}</span>
                </div>
                <span class="summary-item-total">${formatBRL(item.price * item.qty)}</span>
            </div>
        `).join('');

        const subtotal = Cart.subtotal();
        const shipping = shippingFor(subtotal);
        const discount = discountFor(subtotal);
        const total = Math.max(subtotal + shipping - discount, 0);

        summarySubtotal.textContent = formatBRL(subtotal);

        if (shipping === 0) {
            summaryShipping.innerHTML = '<span class="summary-free">Grátis</span>';
        } else {
            summaryShipping.textContent = formatBRL(shipping);
        }

        /* Linha de desconto — só aparece com cupom ativo. */
        if (discount > 0 && appliedCoupon) {
            discountTag.textContent = appliedCoupon.code;
            summaryDiscount.textContent = '− ' + formatBRL(discount);
            discountRow.classList.add('show');
        } else {
            discountRow.classList.remove('show');
        }

        /* Total — animado quando um cupom entra ou sai. */
        if (animate) {
            summaryTotal.classList.remove('flash');
            void summaryTotal.offsetWidth;
            summaryTotal.classList.add('flash');
            animateCurrency(summaryTotal, lastTotal, total);
        } else {
            summaryTotal.textContent = formatBRL(total);
        }
        lastTotal = total;

        return { subtotal, shipping, discount, total };
    };

    renderSummary();

    /* ---------- Apply coupon ---------- */
    const applyCoupon = () => {
        if (couponBtn.disabled) return;          // já validando

        const code = couponInput.value.trim().toUpperCase();

        if (!code) {
            shakeField();
            showFeedback('Digite um código de cupom.', 'error');
            return;
        }
        if (appliedCoupon && appliedCoupon.code === code) {
            showFeedback('Esse cupom já está aplicado.', 'error');
            return;
        }
        const found = COUPONS[code];
        if (!found) {
            shakeField();
            showFeedback('Cupom inválido ou expirado.', 'error');
            return;
        }

        /* Estado de carregamento — dá a sensação de validação real. */
        couponBtn.disabled = true;
        couponBtn.classList.add('loading');
        couponBtn.innerHTML = '<span class="spinner"></span>';

        setTimeout(() => {
            appliedCoupon = { code, ...found };

            const subtotal = Cart.subtotal();
            const discount = discountFor(subtotal);

            /* Recolhe o gatilho + campo e mostra o cartão de cupom aplicado. */
            couponEntry.classList.remove('open');
            couponToggle.classList.add('is-hidden');
            couponToggle.setAttribute('aria-expanded', 'false');
            clearFeedback();

            appliedCodeEl.textContent = code;
            couponApplied.classList.add('show');

            couponSavings.classList.add('show');
            animateCurrency(savingsValueEl, 0, discount, 700);

            couponBtn.disabled = false;
            couponBtn.classList.remove('loading');
            couponBtn.textContent = 'Aplicar';

            renderSummary(true);
        }, 650);
    };

    /* ---------- Remove coupon ---------- */
    const removeCoupon = () => {
        appliedCoupon = null;
        couponApplied.classList.remove('show');
        couponSavings.classList.remove('show');
        couponToggle.classList.remove('is-hidden');
        couponInput.value = '';
        clearFeedback();
        renderSummary(true);
    };

    /* ---------- Coupon events ---------- */
    if (couponToggle) {
        couponToggle.addEventListener('click', () => {
            setEntryOpen(!couponEntry.classList.contains('open'));
        });
    }

    if (couponBtn) couponBtn.addEventListener('click', applyCoupon);

    if (couponInput) {
        couponInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); }
        });
        couponInput.addEventListener('input', () => {
            if (couponFeedback.classList.contains('error')) clearFeedback();
        });
    }

    const couponRemoveBtn = document.getElementById('couponRemove');
    if (couponRemoveBtn) couponRemoveBtn.addEventListener('click', removeCoupon);

    /* ---------- Submit / finalize order ---------- */
    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();

            /* ===== VERIFICAÇÃO DE LOGIN AO "FINALIZAR PEDIDO" =====
               VALIDAÇÃO DA SESSÃO antes de processar o pagamento — proteção
               extra além do guard de rota no <head> (cobre o caso de a
               sessão expirar enquanto o usuário preenche o formulário). */
            if (typeof Auth === 'undefined' || !Auth.isLoggedIn()) {
                /* REDIRECIONAMENTO ao login, com retorno ao checkout. */
                location.replace('login.html?redirect=checkout.html');
                return;
            }

            if (!form.checkValidity()) {
                form.reportValidity();
                return;
            }

            // Loading state
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner"></span> Processando...';

            setTimeout(() => {
                // Generate order id
                const orderNum = String(Math.floor(100000 + Math.random() * 900000));
                const orderId = '#AG-' + orderNum;
                document.getElementById('orderId').textContent = orderId;

                // Save to the logged-in user's order history
                if (typeof Auth !== 'undefined' && Auth.isLoggedIn()) {
                    const items = Cart.get();
                    const subtotal = Cart.subtotal();
                    const shipping = shippingFor(subtotal);
                    const discount = discountFor(subtotal);
                    const orderTotal = Math.max(subtotal + shipping - discount, 0);
                    Auth.addOrder({
                        id: orderId,
                        date: new Date().toISOString(),
                        type: 'Compra',
                        status: 'Confirmado',
                        items: items.map(i => ({ name: i.name, qty: i.qty, price: i.price })),
                        coupon: appliedCoupon ? appliedCoupon.code : null,
                        discount: discount,
                        total: orderTotal
                    });

                    /* Analytics: registra a compra finalizada (funil de conversão) */
                    if (window.Analytics) {
                        Analytics.track('purchase', {
                            value: orderTotal,
                            meta: {
                                order_id: orderId,
                                items: items.reduce((n, i) => n + i.qty, 0),
                                coupon: appliedCoupon ? appliedCoupon.code : null
                            }
                        });
                    }
                }

                // Clear cart and show success
                Cart.clear();

                grid.style.display = 'none';
                if (title) title.style.display = 'none';
                successState.classList.add('show');

                window.scrollTo({ top: 0, behavior: 'smooth' });
            }, 1800);
        });
    }
});
