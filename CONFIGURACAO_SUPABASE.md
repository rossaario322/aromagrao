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

## PARTE 5 — E-mail de confirmação de conta

> ⚠️ **A causa nº 1 de "o e-mail não chega" é o limite do Supabase.**
> O serviço de e-mail embutido do Supabase é **só para testes** e envia
> **poucos e-mails por hora** (cerca de 2 a 4 no plano grátis). Depois
> disso ele **para de enviar silenciosamente** — sem erro visível.
> Para uso real (e em produção) é **obrigatório** configurar um SMTP
> próprio.

### Passo 1 — Decidir: confirmação LIGADA ou DESLIGADA?

**Authentication → Sign In / Providers → Email → "Confirm email"**

| Estado | O que acontece |
|---|---|
| **Desligado** | A conta é criada e o usuário já entra na hora. **Nenhum e-mail é enviado** (isso é normal, não é bug). Bom para testar rápido. |
| **Ligado** | A conta é criada mas o usuário só entra após clicar no link do e-mail. **Exige envio de e-mail funcionando.** |

Se você **quer** o e-mail de confirmação, deixe **Ligado**. Se só quer
testar o cadastro sem e-mail, deixe **Desligado**.

### Passo 2 — Configurar um SMTP próprio (recomendado / produção)

Sem SMTP próprio, o e-mail é limitado e cai em spam com frequência.

> **Qual provedor escolher?**
>
> - **NÃO tem domínio próprio** (site no GitHub Pages, `.github.io`):
>   use o **Brevo**. Ele deixa verificar só **um e-mail remetente**
>   (pode ser um Gmail) e enviar para **qualquer pessoa**.
> - **TEM domínio próprio**: pode usar **Resend** ou **Brevo** e
>   verificar o domínio (configura SPF/DKIM no DNS).
>
> ⚠️ **Cuidado com o Resend sem domínio:** no plano grátis e **sem um
> domínio verificado**, o Resend só envia de `onboarding@resend.dev`
> e **só para o e-mail da própria conta Resend**. Não serve para um
> site real — por isso recomendamos o Brevo quando não há domínio.

#### Opção A — Brevo (recomendado quando não há domínio próprio)

1. Crie conta grátis em <https://www.brevo.com> (300 e-mails/dia).
2. **Verifique o e-mail remetente:** painel Brevo →
   **Senders, Domains & Dedicated IPs → Senders → Add a Sender** →
   informe o nome (`Aroma & Grão`) e um e-mail seu (pode ser Gmail).
   O Brevo manda um e-mail de confirmação — **clique no link** para
   o remetente ficar verificado.
3. **Pegue as credenciais SMTP:** Brevo → **SMTP & API → aba SMTP**:
   - Host: `smtp-relay.brevo.com`
   - Porta: `587`
   - Login: o e-mail da sua conta Brevo
   - Senha: clique em **Generate a new SMTP key** e copie a chave
     (a senha do SMTP **não** é a senha da conta — é essa chave).
4. No Supabase: **Authentication → Emails → Configurações SMTP** →
   ligue **"Habilitar SMTP personalizado"** e preencha:

   | Campo | Valor |
   |---|---|
   | Endereço do remetente | o e-mail verificado no passo 2 |
   | Nome do remetente | `Aroma & Grão` |
   | Host | `smtp-relay.brevo.com` |
   | Porta | `587` |
   | Nome de usuário | o login (e-mail da conta Brevo) |
   | Senha | a SMTP key gerada no passo 3 |

5. Clique em **Salvar alterações** UMA vez. Depois **recarregue a
   página** e confirme que o toggle continua verde.

#### Opção B — Resend (só com domínio próprio verificado)

1. Crie conta em <https://resend.com> (3.000 e-mails/mês).
2. **Domains → Add Domain** → adicione seu domínio e configure no DNS
   os registros SPF/DKIM que o Resend mostrar. Aguarde ficar verde.
3. **API Keys → Create API Key** (Full access) → copie a chave `re_...`.
4. No Supabase, em **Configurações SMTP**:
   - Endereço do remetente: `nao-responda@seudominio.com`
   - Nome do remetente: `Aroma & Grão`
   - Host: `smtp.resend.com` · Porta: `587`
   - Nome de usuário: `resend` · Senha: a chave `re_...`
5. Salve, recarregue e confira o toggle verde.

> 🔑 **Erro mais comum (vale para os dois):** o campo **Senha** fica
> em branco toda vez que a página é reaberta (o Supabase esconde por
> segurança). Se você clicar em **Salvar** com ele vazio, salva SEM
> senha e o envio falha. Sempre **cole a senha de novo** antes de
> salvar qualquer alteração no SMTP.

Com SMTP próprio o limite some (passa a ser o do provedor) e os
e-mails chegam de forma confiável, local e em produção.

### Passo 3 — Conferir os modelos de e-mail

**Authentication → Emails → Templates → "Confirm signup"** — o modelo
padrão já funciona. O link de confirmação usa a variável
`{{ .ConfirmationURL }}` — não apague essa variável.

### Passo 4 — Liberar a URL de retorno

O link do e-mail devolve o usuário para `login.html`. Esse endereço
precisa estar na lista de **Redirect URLs** (PARTE 1, item 3) — o
mesmo `/**` já usado para o Google cobre isto.

### Como o site lida com isso

- O botão **Criar Conta** chama `signUp()` com `emailRedirectTo`
  apontando para `login.html` (ajusta-se sozinho a local e produção).
- Se a confirmação estiver ligada, a tela mostra **"Conta criada,
  confirme o e-mail"** e um botão **"reenviar o e-mail"** (com espera
  de 60s para não estourar o limite).
- Se o e-mail já existir, o site avisa **"Já existe uma conta com
  este e-mail"** em vez de fingir que criou.
- Erros de limite de envio aparecem com mensagem clara explicando a
  causa.

---

## PARTE 6 — Diagnóstico de problemas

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
