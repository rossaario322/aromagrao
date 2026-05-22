/* ============================================================
   Aroma & Grão — Camada de autenticação (Supabase)
   ------------------------------------------------------------
   Toda a autenticação acontece no navegador, direto contra o
   Supabase Auth. A pasta backend/ (Node + SQLite) é LEGADO e
   não é usada por nenhuma página deste site.

   POR QUE O LOGIN PAROU DE FUNCIONAR (causa raiz):
   A versão antiga deste arquivo lia o token "na mão" do
   localStorage e fazia JSON.parse('sb-...-auth-token'). O
   supabase-js v2 atual grava esse valor codificado em base64
   (prefixo "base64-"), então o JSON.parse SEMPRE falhava e o
   app achava que NINGUÉM estava logado — mesmo após um login
   bem-sucedido. Resultado: a página de conta rejeitava o
   usuário e o jogava de volta para o login.

   CORREÇÃO: usamos a API oficial e ASSÍNCRONA do Supabase
   (getSession / onAuthStateChange) e mantemos um cache em
   memória (_user) + uma Promise (Auth.ready) que avisa quando
   a sessão inicial já foi verificada.
   ============================================================ */
(function () {
    'use strict';

    const supabase = window.supabaseClient || null;
    if (!supabase) {
        console.error('[Auth] window.supabaseClient não existe. ' +
            'Verifique se supabase-client.js carregou sem erros ANTES de auth.js.');
    }

    /* ---------- Estado em memória ---------- */
    let _user = null;
    let _recoverySession = false; /* true quando Supabase detecta link de recuperação de senha */
    let _resolveReady;
    let _readyDone = false;
    const ready = new Promise(res => { _resolveReady = res; });
    function markReady() {
        if (_readyDone) return;
        _readyDone = true;
        _resolveReady(_user);
    }

    /* ---------- Sincronização entre abas (BroadcastChannel) ----------
       Quando o usuário faz login ou logout em uma aba, todas as outras
       abas do mesmo navegador recebem a mensagem e revalidam a sessão.   */
    const _bc = typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('ag_auth_sync') : null;

    if (_bc) {
        _bc.onmessage = (ev) => {
            if (!supabase) return;
            const { type } = ev.data || {};
            if (type === 'SIGNED_OUT' || type === 'SIGNED_IN' || type === 'USER_CHANGED') {
                /* Re-lê a sessão do Supabase para ter o estado real */
                supabase.auth.getSession().then(({ data }) => {
                    const newUser = data && data.session ? data.session.user : null;
                    setUser(newUser);
                    if (!newUser && _readyDone) {
                        /* Dispara evento de deslogado para que as páginas reajam */
                        document.dispatchEvent(new Event('auth:signout'));
                    }
                });
            }
        };
    }

    /* ============================================================
       Validação de formulários
       ============================================================ */
    const AuthValidate = {
        name(v) {
            v = (v || '').trim();
            if (!v) return 'Informe o seu nome.';
            if (v.length < 2) return 'O nome é muito curto.';
            if (v.length > 60) return 'O nome é muito longo.';
            return '';
        },
        email(v) {
            v = (v || '').trim();
            if (!v) return 'Informe o seu e-mail.';
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Digite um e-mail válido.';
            return '';
        },
        password(v) {
            if (!v) return 'Crie uma senha.';
            if (v.length < 8) return 'A senha deve ter no mínimo 8 caracteres.';
            if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return 'Use letras e números na senha.';
            return '';
        },
        confirm(v, password) {
            if (!v) return 'Confirme a sua senha.';
            if (v !== password) return 'As senhas não coincidem.';
            return '';
        }
    };

    function passwordStrength(p) {
        if (!p) return 0;
        let s = 0;
        if (p.length >= 8) s++;
        if (p.length >= 12) s++;
        if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
        if (/[0-9]/.test(p)) s++;
        if (/[^A-Za-z0-9]/.test(p)) s++;
        return Math.min(s, 4);
    }

    /* ============================================================
       Helpers internos
       ============================================================ */
    const favKey = uid => 'aromagrao_favs_' + uid;
    const orderKey = uid => 'aromagrao_orders_' + uid;

    function readJSON(key) {
        try { return JSON.parse(localStorage.getItem(key)) || []; }
        catch { return []; }
    }

    /* Converte o usuário do Supabase para o formato usado no app */
    function mapUser(u) {
        if (!u) return null;
        const meta = u.user_metadata || {};
        return {
            id: u.id,
            email: u.email || '',
            name: meta.name || meta.full_name || (u.email ? u.email.split('@')[0] : 'Usuário'),
            createdAt: u.created_at || null,
            favorites: readJSON(favKey(u.id)),
            orders: readJSON(orderKey(u.id))
        };
    }

    function setUser(supabaseUser) {
        const prev = _user;
        _user = mapUser(supabaseUser);
        document.dispatchEvent(new CustomEvent('auth:change', { detail: _user }));

        /* Notifica outras abas após a inicialização estar completa */
        if (_readyDone && _bc) {
            const prevId = prev && prev.id;
            const nextId = _user && _user.id;
            if (!nextId && prevId) {
                _bc.postMessage({ type: 'SIGNED_OUT' });
            } else if (nextId && !prevId) {
                _bc.postMessage({ type: 'SIGNED_IN', userId: nextId });
            } else if (nextId && prevId && nextId !== prevId) {
                _bc.postMessage({ type: 'USER_CHANGED', userId: nextId });
            }
        }
    }

    /* Traduz os erros do Supabase para mensagens claras em PT-BR */
    function friendlyError(error) {
        if (!error) return 'Ocorreu um erro inesperado. Tente novamente.';
        /* Mostra o erro bruto do Supabase no console para diagnóstico. */
        console.error('[auth] erro bruto do Supabase:', error.status || error.code || '', '-', error.message || error);
        const msg = (error.message || '').toLowerCase();
        const status = error.status || error.code;

        /* ----- Erros de ENVIO DE E-MAIL (verificados antes do rate
           limit genérico, pois a mensagem do Supabase também contém
           a palavra "rate") ----- */
        if (msg.includes('email rate limit') || msg.includes('over_email_send_rate_limit') ||
            (msg.includes('email') && msg.includes('rate')))
            return 'Limite de envio de e-mails do Supabase atingido. O serviço grátis envia ' +
                   'poucos e-mails por hora — aguarde cerca de 1 hora OU configure um SMTP ' +
                   'próprio (veja CONFIGURACAO_SUPABASE.md, PARTE 5).';
        if (msg.includes('error sending') && msg.includes('mail'))
            return 'O Supabase não conseguiu enviar o e-mail. Configure um servidor SMTP em ' +
                   'Authentication → Emails (veja CONFIGURACAO_SUPABASE.md, PARTE 5).';
        if (msg.includes('already confirmed'))
            return 'Esta conta já está confirmada — você já pode entrar normalmente.';
        if (msg.includes('for security purposes') || msg.includes('you can only request this after'))
            return 'Aguarde alguns segundos antes de pedir outro e-mail e tente novamente.';

        if (status === 429 || msg.includes('rate limit') || msg.includes('too many'))
            return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
        if (msg.includes('invalid login credentials'))
            return 'E-mail ou senha incorretos.';
        if (msg.includes('email not confirmed'))
            return 'Você precisa confirmar o seu e-mail antes de entrar. Verifique a caixa de entrada (e o spam).';
        if (msg.includes('already registered') || msg.includes('already been registered') || msg.includes('user already'))
            return 'Já existe uma conta com este e-mail. Tente entrar ou recuperar a senha.';
        if (msg.includes('password should be') || msg.includes('weak password') || msg.includes('password is too'))
            return 'A senha é muito fraca. Use no mínimo 8 caracteres, com letras e números.';
        if (msg.includes('signups not allowed') || msg.includes('signup is disabled') || msg.includes('logins are disabled'))
            return 'O cadastro/login por e-mail está desativado no painel do Supabase (Authentication → Providers → Email).';
        if (msg.includes('invalid api key') || msg.includes('no api key'))
            return 'A chave de API do Supabase é inválida. Confira a chave pública em supabase-client.js.';
        if (msg.includes('provider is not enabled') || msg.includes('unsupported provider') ||
            msg.includes('oauth provider'))
            return 'O login com Google não está ativado no Supabase (Authentication → Providers → Google).';
        if (msg.includes('redirect') && msg.includes('not allowed'))
            return 'A URL de retorno não está liberada no Supabase (Authentication → URL Configuration → Redirect URLs).';
        if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed') || msg.includes('fetch'))
            return 'Não foi possível conectar ao Supabase. Verifique a sua internet e se a URL/chave em supabase-client.js estão corretas.';
        return error.message || 'Ocorreu um erro inesperado. Tente novamente.';
    }

    /* ============================================================
       Sincroniza favoritos / pedidos com o banco
       ============================================================ */
    async function syncData() {
        if (!_user || !supabase) return;
        const uid = _user.id;
        try {
            const { data: favData, error: favErr } =
                await supabase.from('favorites').select('coffee_data').eq('user_id', uid);
            if (favErr) {
                console.warn('[Auth] Não foi possível ler favoritos:', favErr.message);
            } else if (favData) {
                _user.favorites = favData.map(d => d.coffee_data).filter(Boolean);
                localStorage.setItem(favKey(uid), JSON.stringify(_user.favorites));
            }

            const { data: orderData, error: orderErr } =
                await supabase.from('orders').select('order_data')
                    .eq('user_id', uid).order('created_at', { ascending: false });
            if (orderErr) {
                console.warn('[Auth] Não foi possível ler pedidos:', orderErr.message);
            } else if (orderData) {
                _user.orders = orderData.map(d => d.order_data).filter(Boolean);
                localStorage.setItem(orderKey(uid), JSON.stringify(_user.orders));
            }
            document.dispatchEvent(new Event('favorites:change'));
        } catch (e) {
            console.warn('[Auth] syncData falhou:', e);
        }
    }

    /* ============================================================
       Inicialização — restaura a sessão e observa mudanças
       ============================================================ */
    async function init() {
        if (!supabase) { markReady(); return; }
        try {
            const { data, error } = await supabase.auth.getSession();
            if (error) console.error('[Auth] getSession:', error.message);
            setUser(data && data.session ? data.session.user : null);
        } catch (e) {
            console.error('[Auth] Falha ao restaurar a sessão:', e);
            setUser(null);
        }
        markReady();

        /* Mantém o cache em dia: login, logout, refresh de token, etc. */
        supabase.auth.onAuthStateChange((event, session) => {
            /* Evento especial: usuário chegou pelo link de recuperação de senha.
               Detectado aqui porque o Supabase processa o hash da URL de forma
               assíncrona — o evento pode chegar antes OU depois do DOMContentLoaded. */
            if (event === 'PASSWORD_RECOVERY') {
                _recoverySession = true;
                setUser(session ? session.user : null);
                document.dispatchEvent(new CustomEvent('auth:recovery'));
                return;
            }
            setUser(session ? session.user : null);
            if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
                setTimeout(syncData, 0);
            }
        });

        if (_user) setTimeout(syncData, 0);
    }

    /* ============================================================
       API pública — window.Auth
       ============================================================ */
    const Auth = {
        /* Promise que resolve quando a sessão inicial já foi verificada */
        ready,

        /* Usuário atual (síncrono) — null até Auth.ready resolver */
        currentUser() { return _user; },
        isLoggedIn() { return !!_user; },

        /* true se a sessão atual veio de um link de recuperação de senha */
        isRecoverySession() { return _recoverySession; },

        /* Versão assíncrona segura (espera a sessão ser restaurada) */
        async getUser() { await ready; return _user; },

        /* Guarda de rota — protege páginas que exigem login.
           Esconde a página até a verificação terminar (evita "piscar").
           Após exibir a página, continua vigiando: se a sessão expirar
           ou o usuário deslogar em outra aba, redireciona imediatamente. */
        protectPage(returnTo) {
            try { document.documentElement.style.visibility = 'hidden'; } catch (e) {}
            ready.then(() => {
                const page = returnTo || location.pathname.split('/').pop() || 'conta.html';
                const goLogin = () => location.replace('login.html?redirect=' + encodeURIComponent(page));

                if (_user) {
                    try { document.documentElement.style.visibility = ''; } catch (e) {}
                    /* Vigilia contínua — reage a logout desta aba ou de outra aba */
                    document.addEventListener('auth:change', (e) => { if (!e.detail) goLogin(); });
                    document.addEventListener('auth:signout', goLogin);
                } else {
                    goLogin();
                }
            });
        },

        /* Para a página de login — se já está logado, sai dela */
        redirectIfLoggedIn(defaultTarget) {
            ready.then(() => {
                if (!_user) return;
                const t = new URLSearchParams(location.search).get('redirect') || defaultTarget || 'conta.html';
                location.replace(t);
            });
        },

        /* ---------- Cadastro ---------- */
        async register({ name, email, password }) {
            name = (name || '').trim();
            email = (email || '').trim().toLowerCase();
            const err = AuthValidate.name(name) || AuthValidate.email(email) || AuthValidate.password(password);
            if (err) throw new Error(err);
            if (!supabase) throw new Error('Conexão com o Supabase indisponível. Recarregue a página.');

            /* emailRedirectTo: para onde o link DO E-MAIL de confirmação
               leva o usuário ao ser clicado. Usa location.origin, então
               funciona igual em localhost e em produção, sem editar nada. */
            const emailRedirectTo = location.origin +
                location.pathname.replace(/[^/]*$/, 'login.html');

            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: { data: { name }, emailRedirectTo }
            });
            if (error) throw new Error(friendlyError(error));

            /* Proteção anti-enumeração do Supabase: quando o e-mail JÁ
               existe, o signUp NÃO retorna erro — devolve um usuário com
               "identities" vazio e sem session. Detectamos isso para não
               mostrar "conta criada" de forma enganosa (nenhum e-mail
               novo é enviado nesse caso). */
            if (data.user && Array.isArray(data.user.identities) &&
                data.user.identities.length === 0) {
                throw new Error('Já existe uma conta com este e-mail. Tente entrar ou recuperar a senha.');
            }

            /* Sem "session" => o projeto exige confirmação de e-mail. */
            const needsConfirmation = !data.session;
            if (data.session) setUser(data.session.user);
            return { needsConfirmation, email };
        },

        /* ---------- Reenviar o e-mail de confirmação ----------
           Usado quando o e-mail não chegou (caiu no spam, atraso do
           provedor, ou limite de envio momentâneo do Supabase). */
        async resendConfirmation(email) {
            email = (email || '').trim().toLowerCase();
            if (AuthValidate.email(email)) throw new Error('Digite um e-mail válido.');
            if (!supabase) throw new Error('Conexão com o Supabase indisponível.');
            const emailRedirectTo = location.origin +
                location.pathname.replace(/[^/]*$/, 'login.html');
            const { error } = await supabase.auth.resend({
                type: 'signup',
                email,
                options: { emailRedirectTo }
            });
            if (error) throw new Error(friendlyError(error));
        },

        /* ---------- Login ---------- */
        async login(email, password) {
            email = (email || '').trim().toLowerCase();
            if (AuthValidate.email(email) || !password) {
                throw new Error('E-mail ou senha incorretos.');
            }
            if (!supabase) throw new Error('Conexão com o Supabase indisponível. Recarregue a página.');

            const { data, error } = await supabase.auth.signInWithPassword({ email, password });
            if (error) throw new Error(friendlyError(error));

            setUser(data.session ? data.session.user : data.user);
            await syncData();
            return _user;
        },

        /* ---------- Login / cadastro com Google (OAuth) ----------
           Um único fluxo serve para ENTRAR e para CRIAR CONTA: na
           primeira vez o Supabase cria o usuário automaticamente em
           auth.users (e o trigger handle_new_user cria o profile).

           O navegador é redirecionado para a tela do Google. Ao
           voltar, o Supabase processa o ?code= da URL graças ao
           detectSessionInUrl:true e cria a sessão sozinho. */
        async loginWithGoogle(redirectTo) {
            if (!supabase) throw new Error('Conexão com o Supabase indisponível. Recarregue a página.');

            /* Volta para login.html preservando o destino final em
               ?redirect=, para o login.js encaminhar o usuário depois. */
            const base = location.origin +
                location.pathname.replace(/[^/]*$/, 'login.html');
            const callbackUrl = redirectTo
                ? base + '?redirect=' + encodeURIComponent(redirectTo)
                : base;

            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: callbackUrl,
                    /* prompt=select_account: deixa o usuário escolher
                       a conta Google em vez de logar direto na última. */
                    queryParams: { prompt: 'select_account' }
                }
            });
            /* Em caso de sucesso o navegador JÁ foi redirecionado —
               o código abaixo só roda se o redirecionamento falhar. */
            if (error) throw new Error(friendlyError(error));
        },

        /* ---------- Recuperação de senha ---------- */
        async sendPasswordReset(email) {
            email = (email || '').trim().toLowerCase();
            if (AuthValidate.email(email)) throw new Error('Digite um e-mail válido.');
            if (!supabase) throw new Error('Conexão com o Supabase indisponível.');
            const redirectTo = location.origin +
                location.pathname.replace(/[^/]*$/, 'login.html') + '?reset=1';
            const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
            if (error) throw new Error(friendlyError(error));
        },

        async updatePassword(newPassword) {
            const err = AuthValidate.password(newPassword);
            if (err) throw new Error(err);
            if (!supabase) throw new Error('Conexão com o Supabase indisponível.');
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) throw new Error(friendlyError(error));
        },

        /* ---------- Logout ---------- */
        async logout() {
            const uid = _user && _user.id;
            try { await supabase.auth.signOut(); }
            catch (e) { console.warn('[Auth] signOut:', e); }
            if (uid) {
                localStorage.removeItem(favKey(uid));
                localStorage.removeItem(orderKey(uid));
            }
            setUser(null);
        },

        /* ---------- Favoritos ---------- */
        async toggleFavorite(coffee) {
            if (!_user || !coffee) return null;
            const uid = _user.id;
            let favs = (_user.favorites || []).slice();
            const exists = favs.some(f => f.id === coffee.id);
            favs = exists ? favs.filter(f => f.id !== coffee.id) : favs.concat([coffee]);

            /* Atualiza o cache na hora para a interface responder imediatamente */
            _user.favorites = favs;
            localStorage.setItem(favKey(uid), JSON.stringify(favs));
            document.dispatchEvent(new Event('favorites:change'));

            if (supabase) {
                try {
                    if (exists) {
                        const { error } = await supabase.from('favorites').delete()
                            .match({ user_id: uid, coffee_id: String(coffee.id) });
                        if (error) console.warn('[Auth] remover favorito:', error.message);
                    } else {
                        const { error } = await supabase.from('favorites')
                            .upsert({ user_id: uid, coffee_id: String(coffee.id), coffee_data: coffee },
                                    { onConflict: 'user_id,coffee_id' });
                        if (error) console.warn('[Auth] salvar favorito:', error.message);
                    }
                } catch (e) { console.warn('[Auth] favorito:', e); }
            }
            return _user;
        },

        async removeFavorite(coffeeId) {
            if (!_user) return;
            const uid = _user.id;
            _user.favorites = (_user.favorites || []).filter(f => f.id !== coffeeId);
            localStorage.setItem(favKey(uid), JSON.stringify(_user.favorites));
            document.dispatchEvent(new Event('favorites:change'));
            if (supabase) {
                try {
                    const { error } = await supabase.from('favorites').delete()
                        .match({ user_id: uid, coffee_id: String(coffeeId) });
                    if (error) console.warn('[Auth] remover favorito:', error.message);
                } catch (e) { console.warn('[Auth] remover favorito:', e); }
            }
        },

        isFavorite(coffeeId) {
            return !!_user && (_user.favorites || []).some(f => f.id === coffeeId);
        },

        /* ---------- Pedidos ---------- */
        async addOrder(order) {
            if (!_user || !order) return null;
            const uid = _user.id;
            _user.orders = [order].concat(_user.orders || []);
            localStorage.setItem(orderKey(uid), JSON.stringify(_user.orders));
            if (supabase) {
                try {
                    const { error } = await supabase.from('orders')
                        .insert({ user_id: uid, order_data: order });
                    if (error) console.warn('[Auth] salvar pedido:', error.message);
                } catch (e) { console.warn('[Auth] salvar pedido:', e); }
            }
            return _user;
        },

        /* Recarrega favoritos/pedidos do banco */
        syncData
    };

    /* ---------- Exposição global ---------- */
    window.Auth = Auth;
    window.AuthValidate = AuthValidate;
    window.passwordStrength = passwordStrength;

    /* ---------- Start ---------- */
    init();
})();
