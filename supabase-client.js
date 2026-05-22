/* ============================================================
   Aroma & Grão — Cliente Supabase (instância única e compartilhada)
   ------------------------------------------------------------
   A "anon key" / "publishable key" é PÚBLICA por natureza: pode
   ficar no código do frontend sem problema. A segurança real vem
   das políticas de RLS (Row Level Security) no banco — não de
   esconder esta chave.

   ⚠️ NUNCA coloque aqui a "service_role" / "secret key".
   ============================================================ */
(function () {
    'use strict';

    /* ---------- Configuração do projeto Supabase ----------
       Pegue estes valores em: Supabase → Project Settings → API */
    const SUPABASE_URL = 'https://opzgkygcpdcnsajkunal.supabase.co';
    const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9wemdreWdjcGRjbnNhamt1bmFsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk0MjQ5OTAsImV4cCI6MjA5NTAwMDk5MH0.7WyGmoSxfRTi-g2GgtzE_487yjMvFzuDqZ7qIc5JVr4';

    /* ---------- Verificações de sanidade (erros claros no console) ---------- */
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        console.error(
            '[Supabase] A biblioteca @supabase/supabase-js NÃO carregou.\n' +
            'Confira se a tag <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2">' +
            '</script> aparece ANTES de supabase-client.js e se há conexão com a internet.'
        );
        return;
    }
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(SUPABASE_URL)) {
        console.error('[Supabase] SUPABASE_URL parece inválida:', SUPABASE_URL);
    }
    if (!SUPABASE_KEY || SUPABASE_KEY.length < 20 || SUPABASE_KEY.includes('YOUR_')) {
        console.error('[Supabase] SUPABASE_KEY ausente/incompleta. ' +
            'Copie a chave pública (anon / publishable) em Project Settings → API.');
    }
    if (/service_role|sb_secret_/i.test(SUPABASE_KEY)) {
        console.error('[Supabase] PERIGO: parece uma SECRET KEY no frontend! ' +
            'Use somente a chave PÚBLICA (anon / publishable).');
    }

    /* ---------- Instância única usada por todas as páginas ---------- */
    window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
            persistSession: true,      // mantém a sessão entre recarregamentos
            autoRefreshToken: true,    // renova o token JWT automaticamente
            detectSessionInUrl: true   // processa links de confirmação/recuperação de e-mail
        }
    });

    /* Útil para depurar no console do navegador */
    window.SUPABASE_PROJECT_URL = SUPABASE_URL;
})();
