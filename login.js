/* ============================================================
   Aroma & Grão — Lógica da página login / cadastro / senha
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {

    if (typeof Auth === 'undefined') {
        console.error('[login] Auth indisponível — auth.js não carregou.');
    }

    const params = new URLSearchParams(location.search);
    const redirectTarget = params.get('redirect') || 'conta.html';
    /* ?reset=1 => o usuário chegou pelo link de recuperação de senha */
    const recoveryMode = params.get('reset') === '1';

    const panels = {
        login: document.getElementById('panelLogin'),
        register: document.getElementById('panelRegister'),
        forgot: document.getElementById('panelForgot')
    };
    const tabs = document.querySelectorAll('.auth-tab');

    /* Referências ao painel de recuperação — usadas por enterRecoveryMode() */
    const forgotResetFields = document.getElementById('forgotResetFields');
    const forgotEmailInput  = document.getElementById('forgotEmail');
    const forgotSubmitBtn   = document.getElementById('forgotSubmit');
    const forgotIntro       = document.querySelector('#panelForgot .auth-head p');

    /* ============================================================
       MODO DE RECUPERAÇÃO DE SENHA
       Pode ser ativado por três caminhos diferentes:
         1. URL tem ?reset=1  (link do e-mail chegou com parâmetro correto)
         2. Auth.isRecoverySession() === true  (evento PASSWORD_RECOVERY
            já foi processado antes do DOMContentLoaded)
         3. Evento 'auth:recovery'  (evento disparado após DOMContentLoaded)
       A flag _recoveryActivated garante que a UI seja montada só uma vez.
       ============================================================ */
    let _recoveryActivated = false;

    function enterRecoveryMode() {
        if (_recoveryActivated) return;
        _recoveryActivated = true;
        showPanel('forgot');
        const emailField = forgotEmailInput && forgotEmailInput.closest('.auth-field');
        if (emailField) emailField.hidden = true;
        if (forgotResetFields) forgotResetFields.hidden = false;
        if (forgotSubmitBtn) {
            forgotSubmitBtn.textContent = 'Definir nova senha';
            forgotSubmitBtn.dataset.label = 'Definir nova senha';
        }
        if (forgotIntro) forgotIntro.textContent = 'Crie uma nova senha para a sua conta.';
    }

    /* Caminho 1: ?reset=1 na URL */
    if (recoveryMode) enterRecoveryMode();

    /* Caminho 2: Auth já processou o token antes do DOMContentLoaded */
    if (typeof Auth !== 'undefined' && Auth.isRecoverySession()) enterRecoveryMode();

    /* Caminho 3: token processado após DOMContentLoaded */
    document.addEventListener('auth:recovery', enterRecoveryMode);

    /* Safety net: aguarda Auth.ready e confere mais uma vez */
    if (typeof Auth !== 'undefined') {
        Auth.ready.then(() => { if (Auth.isRecoverySession()) enterRecoveryMode(); });
    }

    /* ---------- Erros / mensagens ---------- */
    const clearAllErrors = () => {
        document.querySelectorAll('.field-error').forEach(el => { el.textContent = ''; });
        document.querySelectorAll('.auth-input.invalid').forEach(el => el.classList.remove('invalid'));
        document.querySelectorAll('.auth-error, .auth-success').forEach(el => {
            el.hidden = true;
            el.innerHTML = '';
        });
    };

    const setFieldError = (inputId, msg) => {
        const span = document.querySelector(`.field-error[data-error-for="${inputId}"]`);
        const input = document.getElementById(inputId);
        if (span) span.textContent = msg;
        if (input && input.closest('.auth-input')) input.closest('.auth-input').classList.add('invalid');
    };

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const showBanner = (id, msg) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = `<i class="ph ph-warning-circle"></i> ${esc(msg)}`;
        el.hidden = false;
    };
    const showSuccess = (id, msg) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = `<i class="ph ph-check-circle"></i> ${esc(msg)}`;
        el.hidden = false;
    };

    /* ============================================================
       ERRO DO CALLBACK OAUTH (Google)
       Quando o login social falha, o Supabase devolve o usuário a
       esta página com ?error=... (ou no #hash). Mostramos a causa.
       ============================================================ */
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const oauthError = params.get('error_description') || params.get('error') ||
                       hashParams.get('error_description') || hashParams.get('error');
    if (oauthError) {
        showBanner('loginError',
            'Não foi possível entrar com o Google: ' +
            decodeURIComponent(oauthError).replace(/\+/g, ' '));
        /* Limpa a URL para o erro não reaparecer ao recarregar. */
        history.replaceState(null, '', location.pathname);
    }

    /* ---------- Troca de painel / aba ---------- */
    const showPanel = (name) => {
        Object.entries(panels).forEach(([key, el]) => { if (el) el.hidden = key !== name; });
        tabs.forEach(t => {
            const active = t.dataset.tab === name;
            t.classList.toggle('active', active);
            t.setAttribute('aria-selected', String(active));
        });
        clearAllErrors();
    };

    tabs.forEach(tab => tab.addEventListener('click', () => showPanel(tab.dataset.tab)));
    document.querySelectorAll('[data-goto]').forEach(btn => {
        btn.addEventListener('click', () => showPanel(btn.dataset.goto));
    });

    /* ---------- Mostrar / ocultar senha ---------- */
    document.querySelectorAll('.pw-toggle').forEach(toggle => {
        toggle.addEventListener('click', () => {
            const input = toggle.parentElement.querySelector('input');
            const icon = toggle.querySelector('i');
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            if (icon) icon.className = show ? 'ph ph-eye-slash' : 'ph ph-eye';
        });
    });

    /* ---------- Estado de carregamento dos botões ---------- */
    const setLoading = (btn, loading, label) => {
        if (!btn) return;
        if (loading) {
            if (!btn.dataset.label) btn.dataset.label = btn.textContent;
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner"></span> ' + (label || 'Processando...');
        } else {
            btn.disabled = false;
            btn.textContent = btn.dataset.label || label || 'Enviar';
        }
    };

    /* Limpa o erro do campo conforme o usuário digita */
    document.querySelectorAll('.auth-input input').forEach(input => {
        input.addEventListener('input', () => {
            const span = document.querySelector(`.field-error[data-error-for="${input.id}"]`);
            if (span) span.textContent = '';
            if (input.closest('.auth-input')) input.closest('.auth-input').classList.remove('invalid');
        });
    });

    /* ============================================================
       LOGIN
       ============================================================ */
    document.getElementById('panelLogin').addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAllErrors();

        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;

        let hasError = false;
        const emailErr = AuthValidate.email(email);
        if (emailErr) { setFieldError('loginEmail', emailErr); hasError = true; }
        if (!password) { setFieldError('loginPassword', 'Informe a sua senha.'); hasError = true; }
        if (hasError) return;

        const btn = document.getElementById('loginSubmit');
        setLoading(btn, true, 'Entrando...');
        try {
            await Auth.login(email, password);
            btn.innerHTML = '<i class="ph ph-check"></i> Bem-vindo!';
            location.replace(redirectTarget);
        } catch (err) {
            setLoading(btn, false);
            showBanner('loginError', err.message);
        }
    });

    /* ============================================================
       CADASTRO
       ============================================================ */
    const regPassword = document.getElementById('regPassword');
    const pwStrength = document.getElementById('pwStrength');
    const pwFill = pwStrength ? pwStrength.querySelector('.pw-strength-fill') : null;
    const pwLabel = pwStrength ? pwStrength.querySelector('.pw-strength-label') : null;
    const STRENGTH = [
        { label: 'Muito fraca', cls: 's0' },
        { label: 'Fraca', cls: 's1' },
        { label: 'Razoável', cls: 's2' },
        { label: 'Boa', cls: 's3' },
        { label: 'Forte', cls: 's4' }
    ];

    if (regPassword) {
        regPassword.addEventListener('input', () => {
            const v = regPassword.value;
            if (!v) { pwStrength.hidden = true; return; }
            pwStrength.hidden = false;
            const info = STRENGTH[passwordStrength(v)];
            if (pwFill) pwFill.className = 'pw-strength-fill ' + info.cls;
            if (pwLabel) pwLabel.textContent = info.label;
        });
    }

    document.getElementById('panelRegister').addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAllErrors();

        const name = document.getElementById('regName').value;
        const email = document.getElementById('regEmail').value;
        const password = document.getElementById('regPassword').value;
        const confirm = document.getElementById('regConfirm').value;

        let hasError = false;
        const nameErr = AuthValidate.name(name);
        const emailErr = AuthValidate.email(email);
        const passErr = AuthValidate.password(password);
        const confErr = AuthValidate.confirm(confirm, password);
        if (nameErr) { setFieldError('regName', nameErr); hasError = true; }
        if (emailErr) { setFieldError('regEmail', emailErr); hasError = true; }
        if (passErr) { setFieldError('regPassword', passErr); hasError = true; }
        if (confErr) { setFieldError('regConfirm', confErr); hasError = true; }
        if (hasError) return;

        const btn = document.getElementById('registerSubmit');
        setLoading(btn, true, 'Criando conta...');
        try {
            const { needsConfirmation } = await Auth.register({ name, email, password });
            if (needsConfirmation) {
                /* O Supabase exige confirmação de e-mail: a conta foi criada,
                   mas o usuário só consegue entrar após clicar no link.
                   Permanece na aba "Criar Conta" — não redireciona. */
                setLoading(btn, false);
                const el = document.getElementById('registerSuccess');
                if (el) {
                    el.innerHTML =
                        '<i class="ph ph-envelope"></i>' +
                        '<strong>Conta criada com sucesso!</strong>' +
                        '<p>Enviamos um e-mail de confirmação para <strong>' + esc(email) + '</strong>. ' +
                        'Clique no link do e-mail para ativar a conta e depois entre.</p>' +
                        '<p class="auth-resend">Não recebeu? O e-mail pode levar alguns minutos. ' +
                        'Verifique a caixa de <strong>spam/lixo eletrônico</strong> — ou ' +
                        '<button type="button" class="auth-link" data-resend>reenviar o e-mail</button>.</p>' +
                        '<div class="auth-resend-status" data-resend-status hidden></div>' +
                        '<button type="button" class="auth-link" data-goto="login" ' +
                        'style="margin-top:.6rem">Ir para o Login &rarr;</button>';
                    el.hidden = false;

                    const goLogin = el.querySelector('[data-goto="login"]');
                    if (goLogin) goLogin.addEventListener('click', () => {
                        showPanel('login');
                        const le = document.getElementById('loginEmail');
                        if (le) le.value = email;
                    });

                    /* ----- Reenviar e-mail de confirmação ----- */
                    const resendBtn = el.querySelector('[data-resend]');
                    const resendStatus = el.querySelector('[data-resend-status]');
                    if (resendBtn && resendStatus) {
                        resendBtn.addEventListener('click', async () => {
                            resendBtn.disabled = true;
                            resendStatus.hidden = false;
                            resendStatus.className = 'auth-resend-status';
                            resendStatus.textContent = 'Reenviando...';
                            try {
                                await Auth.resendConfirmation(email);
                                resendStatus.classList.add('ok');
                                resendStatus.textContent =
                                    '✓ E-mail reenviado. Pode levar alguns minutos — confira o spam também.';
                                /* Cooldown de 60s para não estourar o limite do Supabase */
                                let s = 60;
                                resendBtn.textContent = 'aguarde 60s';
                                const tick = setInterval(() => {
                                    s--;
                                    resendBtn.textContent = 'aguarde ' + s + 's';
                                    if (s <= 0) {
                                        clearInterval(tick);
                                        resendBtn.disabled = false;
                                        resendBtn.textContent = 'reenviar o e-mail';
                                    }
                                }, 1000);
                            } catch (err) {
                                resendBtn.disabled = false;
                                resendStatus.classList.add('err');
                                resendStatus.textContent = '✗ ' + err.message;
                            }
                        });
                    }
                }
            } else {
                btn.innerHTML = '<i class="ph ph-check"></i> Conta criada!';
                location.replace(redirectTarget);
            }
        } catch (err) {
            setLoading(btn, false);
            showBanner('registerError', err.message);
        }
    });

    /* ============================================================
       RECUPERAÇÃO DE SENHA
       Etapa 1 (padrão): envia o e-mail com o link de recuperação.
       Etapa 2 (?reset=1): define a nova senha após clicar no link.
       ============================================================ */
    const forgotForm = document.getElementById('panelForgot');

    forgotForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAllErrors();
        const btn = document.getElementById('forgotSubmit');

        /* ----- Etapa 2: definir a nova senha -----
           Ativado quando o usuário chegou pelo link do e-mail (?reset=1,
           evento PASSWORD_RECOVERY, ou auth:recovery). */
        if (_recoveryActivated) {
            const password = document.getElementById('forgotPassword').value;
            const confirm = document.getElementById('forgotConfirm').value;
            let hasError = false;
            const passErr = AuthValidate.password(password);
            const confErr = AuthValidate.confirm(confirm, password);
            if (passErr) { setFieldError('forgotPassword', passErr); hasError = true; }
            if (confErr) { setFieldError('forgotConfirm', confErr); hasError = true; }
            if (hasError) return;

            setLoading(btn, true, 'Salvando...');
            try {
                await Auth.updatePassword(password);
                showSuccess('forgotSuccess', 'Senha redefinida com sucesso! Redirecionando...');
                setLoading(btn, false);
                setTimeout(() => location.replace('conta.html'), 1600);
            } catch (err) {
                setLoading(btn, false);
                showBanner('forgotError', err.message);
            }
            return;
        }

        /* ----- Etapa 1: enviar o e-mail de recuperação ----- */
        const email = document.getElementById('forgotEmail').value;
        const emailErr = AuthValidate.email(email);
        if (emailErr) { setFieldError('forgotEmail', emailErr); return; }

        setLoading(btn, true, 'Enviando...');
        try {
            await Auth.sendPasswordReset(email);
            setLoading(btn, false);
            showSuccess('forgotSuccess',
                'Se existir uma conta com este e-mail, enviamos um link para redefinir a senha. ' +
                'Verifique a sua caixa de entrada e o spam.');
        } catch (err) {
            setLoading(btn, false);
            showBanner('forgotError', err.message);
        }
    });

    /* ============================================================
       LOGIN / CADASTRO COM GOOGLE
       O mesmo botão (em ambos os painéis) inicia o fluxo OAuth.
       Não distingue "entrar" de "criar conta": o Supabase cria o
       usuário automaticamente no primeiro acesso com o Google.
       ============================================================ */
    document.querySelectorAll('[data-google-auth]').forEach(btn => {
        btn.addEventListener('click', async () => {
            clearAllErrors();

            /* Preserva o SVG do botão: salvamos e restauramos o innerHTML
               inteiro (o setLoading padrão apagaria o logo do Google). */
            const originalHTML = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner"></span> Conectando ao Google...';

            try {
                await Auth.loginWithGoogle(redirectTarget);
                /* Sucesso → o navegador é redirecionado para o Google. */
            } catch (err) {
                btn.disabled = false;
                btn.innerHTML = originalHTML;
                const panel = btn.closest('.auth-panel');
                const bannerId = panel && panel.id === 'panelRegister'
                    ? 'registerError' : 'loginError';
                showBanner(bannerId, err.message);
            }
        });
    });
});
