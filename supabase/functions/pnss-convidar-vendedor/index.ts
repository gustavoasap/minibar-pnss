import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function limparTexto(valor: unknown, max: number) {
  return String(valor ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function senhaForte(s: string) {
  return s.length >= 6 && s.length <= 72 && /[a-z]/.test(s) && /[A-Z]/.test(s) && /[0-9]/.test(s) && /[^A-Za-z0-9]/.test(s);
}

const MSG_SENHA = "A senha precisa ter 6+ caracteres, maiúscula, minúscula, número e caractere especial.";

// Ações, escolhidas por body.acao. Todas exigem login; as marcadas (admin) só
// funcionam para administrador (checado com o service role, que nunca chega
// ao navegador):
//  - "criar_login" (admin) { email, senhaProvisoria, nome?, telefone? | vendedorId? }
//      cria o login já confirmado com a senha provisória e marca a conta para
//      TROCAR A SENHA no primeiro acesso (app_metadata, que o próprio usuário
//      não consegue editar). Sem vendedorId cria também o cadastro (nome obrigatório,
//      telefone opcional); com vendedorId liga o login ao cadastro existente.
//  - "resetar_senha" (admin) { vendedorId }             -> e-mail de redefinição.
//  - "alterar_senha" (admin) { vendedorId, novaSenha }  -> define a senha e obriga a troca no próximo acesso.
//  - "concluir_troca_senha"  {}                          -> o próprio usuário, depois de trocar a senha, limpa a marca.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const body = await req.json();
    const acao = String(body.acao ?? "");
    if (!["criar_login", "resetar_senha", "alterar_senha", "concluir_troca_senha", "cadastro_publico"].includes(acao)) {
      return json({ error: "Ação inválida." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // ---------- "Cadastre-se" da tela de login (sem estar logado) ----------
    // O projeto Supabase tem o cadastro público desligado (é compartilhado com
    // outro app); o login do vendedor é criado aqui com o service role, já
    // confirmado. O gatilho pnss_on_auth_user_created cria a linha em vendedores.
    if (acao === "cadastro_publico") {
      const admin = createClient(supabaseUrl, serviceKey, { db: { schema: "pnss" } });
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "sem-ip";
      for (const [chave, limite] of [["cadastro-ip:" + ip, 60], ["cadastro-total", 300]] as [string, number][]) {
        const { error } = await admin.rpc("aplicar_rate_limit", { p_chave: chave, p_limite: limite, p_janela_segundos: 3600 });
        if (error) return json({ error: "Muitos cadastros em pouco tempo. Aguarde alguns minutos e tente de novo." }, 429);
      }
      const nome = limparTexto(body.nome, 120);
      const telefone = limparTexto(body.telefone, 20);
      const email = limparTexto(body.email, 254).toLowerCase();
      const senha = String(body.senha ?? "");
      if (nome.length < 2) return json({ error: "Informe seu nome completo." }, 400);
      if (!EMAIL_REGEX.test(email)) return json({ error: "Informe um e-mail válido." }, 400);
      const digitos = telefone.replace(/\D/g, "");
      if (telefone && (digitos.length < 10 || digitos.length > 11)) {
        return json({ error: "Telefone inválido. Informe com DDD ou deixe em branco." }, 400);
      }
      if (!senhaForte(senha)) return json({ error: MSG_SENHA }, 400);
      const { error: createErr } = await admin.auth.admin.createUser({
        email,
        password: senha,
        email_confirm: true,
        user_metadata: { nome, telefone: telefone || null },
      });
      if (createErr) {
        const jaExiste = /already|registered|exists/i.test(createErr.message ?? "");
        return json({ error: jaExiste ? "Esse e-mail já tem cadastro. Use a aba Entrar." : createErr.message }, 400);
      }
      return json({ ok: true });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "pnss" },
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData.user) {
      return json({ error: "Não autenticado." }, 401);
    }
    const adminClient = createClient(supabaseUrl, serviceKey, { db: { schema: "pnss" } });

    // ---------- O próprio usuário conclui a troca da senha provisória ----------
    if (acao === "concluir_troca_senha") {
      const { error } = await adminClient.auth.admin.updateUserById(userData.user.id, {
        app_metadata: { ...userData.user.app_metadata, trocar_senha: false },
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    // ---------- A partir daqui, só administrador ----------
    const { data: callerVendedor } = await adminClient
      .from("vendedores")
      .select("is_admin")
      .eq("auth_user_id", userData.user.id)
      .single();

    if (!callerVendedor?.is_admin) {
      return json({ error: "Só o administrador pode fazer isso." }, 403);
    }

    const { error: limiteErr } = await adminClient.rpc("aplicar_rate_limit", {
      p_chave: "admin-" + acao + ":" + userData.user.id,
      p_limite: 60,
      p_janela_segundos: 3600,
    });
    if (limiteErr) {
      return json({ error: "Muitas ações em pouco tempo. Aguarde um pouco e tente novamente." }, 429);
    }

    // ---------- Senha de quem já tem login ----------
    if (acao === "resetar_senha" || acao === "alterar_senha") {
      const { data: alvo } = await adminClient
        .from("vendedores")
        .select("id, nome, auth_user_id, is_admin")
        .eq("id", String(body.vendedorId ?? ""))
        .single();
      if (!alvo) return json({ error: "Vendedor não encontrado." }, 404);
      if (!alvo.auth_user_id) return json({ error: "Esse vendedor ainda não tem login." }, 400);
      // Um administrador não mexe na senha de outro administrador.
      if (alvo.is_admin && alvo.auth_user_id !== userData.user.id) {
        return json({ error: "Não é possível alterar a senha de outro administrador." }, 403);
      }

      if (acao === "resetar_senha") {
        const { data: usuario } = await adminClient.auth.admin.getUserById(alvo.auth_user_id);
        const emailAlvo = usuario?.user?.email;
        if (!emailAlvo) return json({ error: "Esse usuário não tem e-mail." }, 400);
        const { error } = await createClient(supabaseUrl, anonKey).auth.resetPasswordForEmail(emailAlvo);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true, email: emailAlvo });
      }

      const novaSenha = String(body.novaSenha ?? "");
      if (!senhaForte(novaSenha)) return json({ error: MSG_SENHA }, 400);
      const { data: usuario } = await adminClient.auth.admin.getUserById(alvo.auth_user_id);
      const { error } = await adminClient.auth.admin.updateUserById(alvo.auth_user_id, {
        password: novaSenha,
        app_metadata: { ...(usuario?.user?.app_metadata ?? {}), trocar_senha: alvo.auth_user_id !== userData.user.id },
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    // ---------- Criar login com senha provisória ----------
    const email = limparTexto(body.email, 254).toLowerCase();
    if (!EMAIL_REGEX.test(email)) return json({ error: "Informe um e-mail válido." }, 400);
    const senhaProvisoria = String(body.senhaProvisoria ?? "");
    if (!senhaForte(senhaProvisoria)) return json({ error: MSG_SENHA }, 400);

    let nome: string;
    let telefone: string;
    let vendedorId: string | null = null;

    if (body.vendedorId) {
      const { data: vendedor } = await adminClient
        .from("vendedores")
        .select("id, nome, telefone, auth_user_id")
        .eq("id", String(body.vendedorId))
        .single();
      if (!vendedor) return json({ error: "Vendedor não encontrado." }, 404);
      if (vendedor.auth_user_id) return json({ error: "Esse vendedor já tem login." }, 400);
      vendedorId = vendedor.id;
      nome = vendedor.nome;
      telefone = vendedor.telefone ?? "";
    } else {
      nome = limparTexto(body.nome, 120);
      telefone = limparTexto(body.telefone, 20);
      if (nome.length < 2) return json({ error: "Informe o nome completo." }, 400);
      const digitos = telefone.replace(/\D/g, "");
      if (telefone && (digitos.length < 10 || digitos.length > 11)) {
        return json({ error: "Telefone inválido. Informe com DDD ou deixe em branco." }, 400);
      }
    }

    const { data: criado, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password: senhaProvisoria,
      email_confirm: true,
      user_metadata: { nome, telefone },
      app_metadata: { trocar_senha: true },
    });

    if (createErr || !criado?.user) {
      const jaExiste = /already|registered|exists/i.test(createErr?.message ?? "");
      return json(
        { error: jaExiste ? "Esse e-mail já tem cadastro." : (createErr?.message ?? "Não foi possível criar o login.") },
        400,
      );
    }

    if (vendedorId) {
      const { error: vincularErr } = await adminClient.rpc("vincular_vendedor_login", {
        p_vendedor_id: vendedorId,
        p_user_id: criado.user.id,
        p_email: email,
      });
      if (vincularErr) {
        return json({ error: "Login criado, mas não foi possível ligar ao cadastro existente." }, 500);
      }
    }

    return json({ ok: true });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
