/* ============================================================
   Aroma & Grão — Subscription checkout logic
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {

    /* ---------- Plan data ---------- */
    const PLANS = {
        degustacao: {
            name: 'Degustação',
            price: 49,
            tagline: 'Comece sua jornada no café especial',
            features: [
                '1 pacote de 250g à sua escolha',
                'Torra sob encomenda',
                'Guia de preparo digital'
            ]
        },
        classico: {
            name: 'Clássico',
            price: 79,
            tagline: 'O favorito dos apreciadores',
            features: [
                '2 pacotes de 250g à sua escolha',
                'Torra sob encomenda',
                'Guia de preparo digital',
                'Frete grátis para todo o Brasil',
                'Brinde mensal surpresa'
            ]
        },
        mestre: {
            name: 'Mestre',
            price: 129,
            tagline: 'Para verdadeiros connoisseurs',
            features: [
                '4 pacotes de 250g à sua escolha',
                'Torra sob encomenda',
                'Guia de preparo digital',
                'Frete grátis prioritário',
                'Kit barista trimestral',
                'Acesso VIP a novos lotes'
            ]
        }
    };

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

    /* ---------- Elements ---------- */
    const grid = document.getElementById('checkoutGrid');
    const successState = document.getElementById('checkoutSuccess');
    const title = document.querySelector('.checkout-title');
    const form = document.getElementById('subscriptionForm');
    const submitBtn = document.getElementById('submitBtn');

    const planRadios = document.querySelectorAll('input[name="plano"]');
    const detailName = document.getElementById('planDetailName');
    const detailTagline = document.getElementById('planDetailTagline');
    const detailFeatures = document.getElementById('planDetailFeatures');
    const subTotal = document.getElementById('subTotal');

    /* ---------- Determine selected plan from URL ---------- */
    const params = new URLSearchParams(window.location.search);
    let current = params.get('plano');
    if (!PLANS[current]) current = 'classico';

    /* ---------- Render selected plan ---------- */
    const renderPlan = (key) => {
        const plan = PLANS[key];
        detailName.textContent = 'Plano ' + plan.name;
        detailTagline.textContent = plan.tagline;
        detailFeatures.innerHTML = plan.features
            .map(f => `<li><i class="ph ph-check"></i> ${f}</li>`)
            .join('');
        subTotal.textContent = 'R$ ' + plan.price;
    };

    planRadios.forEach(radio => {
        radio.checked = (radio.value === current);
        radio.addEventListener('change', () => {
            if (radio.checked) {
                current = radio.value;
                renderPlan(current);
            }
        });
    });

    renderPlan(current);

    /* ---------- Submit / confirm subscription ---------- */
    form.addEventListener('submit', (e) => {
        e.preventDefault();

        /* ===== VERIFICAÇÃO DE LOGIN AO "CONFIRMAR ASSINATURA" =====
           VALIDAÇÃO DA SESSÃO antes de processar o pagamento da assinatura. */
        if (typeof Auth === 'undefined' || !Auth.isLoggedIn()) {
            /* REDIRECIONAMENTO ao login, preservando o plano escolhido. */
            location.replace('login.html?redirect=' + encodeURIComponent('assinatura.html' + location.search));
            return;
        }

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span> Processando...';

        setTimeout(() => {
            const plan = PLANS[current];
            document.getElementById('successPlan').textContent =
                'Plano ' + plan.name + ' — R$ ' + plan.price + '/mês';

            const subNum = String(Math.floor(100000 + Math.random() * 900000));
            const subId = '#AG-SUB-' + subNum;
            document.getElementById('subId').textContent = subId;

            // Save subscription to the logged-in user's order history
            if (typeof Auth !== 'undefined' && Auth.isLoggedIn()) {
                Auth.addOrder({
                    id: subId,
                    date: new Date().toISOString(),
                    type: 'Assinatura',
                    status: 'Ativa',
                    note: 'Plano ' + plan.name + ' — assinatura mensal recorrente.',
                    total: 'R$ ' + plan.price + '/mês'
                });
            }

            grid.style.display = 'none';
            if (title) title.style.display = 'none';
            successState.classList.add('show');

            window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 1800);
    });
});
