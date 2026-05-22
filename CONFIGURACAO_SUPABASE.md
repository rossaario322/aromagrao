# Configuração do Supabase — Aroma & Grão

Checklist completo para o login, recuperação de senha e painel admin
funcionarem **localmente e em produção**.
Tudo abaixo é feito em: <https://supabase.com/dashboard>

---

## PARTE 1 — Login e autenticação

### 1. Banco de dados (schema principal)

1. Abra **SQL Editor → New query**.
2. Cole TODO o conteúdo de `schema.sql` e clique em **Run**.
3. O script é idempotente — pode rodar de novo sem problema.

---

### 2. Provedor de e-mail/senha

**Authentication → Sign In / Providers → Email**

| Configuração | Valor recomendado |
|---|---|
| Enable Email provider | **Ligado** (obrigatório) |
| Confirm email | **Desligado** para testes locais |

> **Se você já criou uma conta enquanto "Confirm email" estava LIGADO**
> e a conta não loga mais, vá em **Authentication → Users**, clique no
> usuário e clique em **Send magic link** ou **Confirm email manually**
> para confirmar a conta manualmente.

---

### 3. URLs de redirecionamento ← CAUSA MAIS COMUM DE PROBLEMAS

**Authentication → URL Configuration**

#### Site URL
Coloque a URL principal de onde o site roda. Exemplos:

- Desenvolvimento local: `http://localhost:5500`
- GitHub Pages: `https://seu-usuario.github.io/nome-do-repositorio`

#### Redirect URLs (adicione TODAS as linhas abaixo)

```
http://localhost:5500/**
http://localhost:5500
http://127.0.0.1:5500/**
http://localhost:3000/**
http://localhost:3000
```

Quando publicar no GitHub Pages, adicione também:
```
https://seu-usuario.github.io/**
https://seu-usuario.github.io/nome-do-repositorio/**
```

> **Por que isso importa:**
> O link de recuperação de senha (e o de confirmação de e-mail) redireciona
> o usuário de volta para o site. Se a URL de destino **não estiver nesta
> lista**, o Supabase redireciona para a Site URL (a página inicial) em vez
> de `login.html?reset=1`. O formulário de nova senha nunca aparece.
>
> O `**` no final é um coringa que cobre qualquer caminho/query string,
> incluindo `login.html?reset=1`.

Clique em **Save** após preencher.

---

### 4. Chaves de API

**Project Settings → API**

- Copie a **Project URL** e a chave **pública** (`anon` / `publishable`)
  para `supabase-client.js`.
- A chave pública pode ficar no código — quem protege os dados é o RLS.
- ⚠️ NUNCA use a `service_role` / `secret key` no frontend.

---

### 5. Onde ver os usuários cadastrados

**Authentication → Users** — e-mail, data de cadastro, status de confirmação.

A tabela `profiles` (Table Editor) guarda apenas o nome e a role.

---

## PARTE 2 — Painel Administrativo

### Passo 1 — Rodar o SQL de configuração do admin

1. Abra **SQL Editor → New query**.
2. Cole TODO o conteúdo de `admin-setup.sql` e clique em **Run**.

O script cria:
- A coluna `role` na tabela `profiles` (valor padrão: `'user'`)
- A função `is_admin()` usada nas políticas RLS
- Políticas RLS que deixam o admin ver/editar todos os dados
- A tabela `marketing_spend` (gastos com anúncios)

---

### Passo 2 — Definir sua conta como administrador

Ainda no **SQL Editor**, rode **apenas esta linha** (substitua pelo seu e-mail):

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = (SELECT id FROM auth.users WHERE email = 'victoreduardoramos50@gmail.com');
```

Confirme que funcionou:
```sql
SELECT id, name, role FROM public.profiles WHERE role = 'admin';
```

Deve aparecer uma linha com seu usuário e `role = admin`.

---

### Passo 3 — Acessar o painel

Com o site rodando via Live Server no VS Code, abra:
```
http://localhost:5500/admin/index.html
```

- Se sua conta tiver `role = 'admin'` → painel carrega normalmente.
- Qualquer outra conta → redirecionada para `index.html` (sem mensagem de erro).
- Conta não logada → redirecionada para `login.html`.

---

## PARTE 3 — Analytics de visitantes

### Passo 1 — Rodar o SQL do analytics

1. Abra **SQL Editor → New query**.
2. Cole TODO o conteúdo de `analytics-setup.sql` e clique em **Run**.
   (Rode antes o `admin-setup.sql`, porque o analytics usa a função
   `is_admin()` criada lá.)

O script cria:
- A tabela `analytics_events` (um registro por evento de visitante)
- Políticas RLS: qualquer visitante pode **inserir** eventos, mas só o
  admin pode **ler** — e ninguém apaga/edita pelo site
- A tabela na publicação de **Realtime** (analytics ao vivo)
- A view `analytics_sessions` (bônus para consultas SQL)

### Passo 2 — Acessar o painel

Abra `admin/analytics.html` (link **Analytics** na barra lateral do admin).
Navegue pelo site em outra aba — os eventos aparecem em tempo real.

### Como funciona

- `analytics.js` roda em todas as páginas públicas e registra eventos
  mesmo para quem **não tem conta**.
- **Visitante único** = `visitor_id` salvo no `localStorage` (só some se
  o usuário limpar o navegador).
- **Visita/sessão** = `session_id` no `sessionStorage`, expira após 30 min
  sem atividade.
- **Bots** são filtrados pelo `navigator.webdriver` e pelo user-agent.
- **Duplicação** é evitada: a mesma página não conta 2x em 3 segundos e
  cada produto conta no máximo 1x por sessão.

> Nenhuma configuração extra de Redirect URL ou CORS é necessária para o
> analytics — ele só usa INSERT na API, já liberado pela chave pública.

---

## PARTE 4 — Login com Google (OAuth)

O site tem o botão **"Entrar com Google"** nas abas de login e de
cadastro. O mesmo fluxo serve para criar conta e para entrar — na
primeira vez o Supabase cria o usuário automaticamente.

### Passo 1 — Ativar o provedor Google no Supabase

**Authentication → Sign In / Providers → Google**

| Campo | O que colocar |
|---|---|
| Enable Sign in with Google | **Ligado** |
| Client ID (for OAuth) | O Client ID do Google Cloud Console |
| Client Secret (for OAuth) | O Client Secret do Google Cloud Console |

Clique em **Save**.

### Passo 2 — Configurar o Google Cloud Console

Em <https://console.cloud.google.com> → **APIs & Services → Credentials**,
no seu **OAuth 2.0 Client ID** (tipo *Web application*):

**Authorized redirect URIs** — adicione EXATAMENTE esta URL (é a do
Supabase, não a do seu site):

```
https://opzgkygcpdcnsajkunal.supabase.co/auth/v1/callback
```

> É o Supabase quem recebe o retorno do Google. Depois o Supabase
> redireciona de volta para o seu site (`login.html`). Por isso o
> redirect do Google aponta para o domínio `.supabase.co`.

### Passo 3 — Liberar a URL de retorno do site

**Authentication → URL Configuration → Redirect URLs** — precisa conter
a URL do seu site (o mesmo `http://localhost:5500/**` da PARTE 1 já
cobre isto). Sem essa liberação o Supabase recusa devolver o usuário
para `login.html` após o Google.

### Como funciona no código

1. O usuário clica em **"Entrar com Google"** → `Auth.loginWithGoogle()`
   chama `supabase.auth.signInWithOAuth({ provider: 'google' })`.
2. O navegador vai para a tela de consentimento do Google.
3. Google → callback do Supabase → o Supabase volta para
   `login.html?redirect=<destino>` com um `?code=` na URL.
4. O `supabase-client.js` tem `detectSessionInUrl: true` — ele troca
   esse `code` por uma sessão **sozinho**, sem código extra.
5. O `login.html` vê que o usuário está logado e o encaminha para o
   destino final (`conta.html`, `checkout.html`, etc.).
6. O trigger `handle_new_user` (no `schema.sql`) cria a linha em
   `profiles` automaticamente — vale tanto para e-mail/senha quanto
   para Google.

### Como testar

1. Abra `login.html` pelo Live Server e clique em **"Entrar com Google"**.
2. Escolha uma conta Google e autorize.
3. Você deve voltar logado, já na página `conta.html`.
4. Confira em **Authentication → Users** no Supabase: o usuário aparece
   com **Provider = google**.
5. Confira em **Table Editor → profiles**: existe uma linha com o `id`
   desse usuário e o nome vindo da conta Google.

---

## PARTE 5 — Diagnóstico de problemas

### "Login funciona uma vez e depois para"

1. Abra o navegador em `login.html` e pressione **F12** (DevTools).
2. Vá na aba **Console**.
3. Tente fazer login e veja a mensagem de erro exata.

Erros mais comuns:

| Mensagem no console | Causa | Solução |
|---|---|---|
| `Email not confirmed` | Conta criada sem confirmar o e-mail | No Supabase: Authentication → Users → confirme manualmente |
| `Invalid login credentials` | E-mail ou senha errados | Redefina a senha pelo link "Esqueci minha senha" |
| `Signups not allowed` | Provider de e-mail desativado | Authentication → Providers → Email → ativar |
| `Failed to fetch` | URL ou chave errada em supabase-client.js | Confira SUPABASE_URL e SUPABASE_KEY |

### "Link de recuperação de senha não funciona"

Causa mais provável: a URL de destino não está na lista de Redirect URLs.

Solução: adicione `http://localhost:5500/**` (e a URL de produção) em
**Authentication → URL Configuration → Redirect URLs** e clique em **Save**.

### "Painel admin redireciona para o site ao invés de abrir"

Causas possíveis:
1. SQL de `admin-setup.sql` ainda não foi rodado → rode agora.
2. Sua conta não tem `role = 'admin'` → rode o UPDATE do Passo 2.
3. Você está acessando via `file://` → use o Live Server (`http://localhost:5500`).

### "Login com Google não funciona"

| Mensagem / sintoma | Causa | Solução |
|---|---|---|
| "O login com Google não está ativado" | Provedor Google desligado | Authentication → Providers → Google → ativar e salvar |
| "redirect_uri_mismatch" (tela do Google) | URL de callback errada no Google Cloud | Adicione `https://opzgkygcpdcnsajkunal.supabase.co/auth/v1/callback` nas *Authorized redirect URIs* |
| Volta para o site mas não loga | URL do site fora da lista de Redirect URLs | Adicione `http://localhost:5500/**` em URL Configuration |
| "A URL de retorno não está liberada" | Mesmo motivo acima | Idem |

---

## CORS

As APIs do Supabase já aceitam qualquer origem — **não há nada de CORS
para configurar**. Se aparecer "erro de CORS" no console, o problema é
quase sempre a URL ou a chave errada em `supabase-client.js`, ou a falta
de uma URL na lista de Redirect URLs.

---

## Teste completo (checklist)

- [ ] `schema.sql` rodado no SQL Editor
- [ ] `admin-setup.sql` rodado no SQL Editor
- [ ] `analytics-setup.sql` rodado no SQL Editor
- [ ] UPDATE de `role = 'admin'` rodado para sua conta
- [ ] Site URL configurada em Authentication → URL Configuration
- [ ] `http://localhost:5500/**` na lista de Redirect URLs
- [ ] "Enable Email provider" ligado em Authentication → Providers → Email
- [ ] "Confirm email" desligado (para testes) OU conta confirmada manualmente
- [ ] Provedor **Google** ligado em Authentication → Providers → Google
- [ ] Client ID e Client Secret do Google preenchidos no Supabase
- [ ] `.../auth/v1/callback` do Supabase nas *Authorized redirect URIs* do Google Cloud
- [ ] Site rodando via Live Server (`http://localhost:5500`), não via `file://`
