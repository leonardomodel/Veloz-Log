/* VelozLog — conexão com o banco (Supabase)
   Carregue DEPOIS da biblioteca (versão fixa, para uma atualização não quebrar o site):
   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>
   A chave publishable PODE ficar no site: quem protege os dados são as regras (RLS) do banco. */
(() => {
  "use strict";

  const URL_BANCO = "https://yddnquvybitknyexhviy.supabase.co";
  const CHAVE_PUBLICA = "sb_publishable_RQlMTVLZl7qu3GQQ8vpQtw_dX2DLrzD";

  // sem a chave (ou se a biblioteca não carregou) o site avisa em vez de quebrar
  const configurado = !CHAVE_PUBLICA.startsWith("COLE_AQUI") && !!(window.supabase && window.supabase.createClient);
  if (!configurado) {
    console.warn("[VelozDB] Supabase não configurado: cole a publishable key em /js/banco.js (ou a biblioteca não carregou).");
    window.VelozDB = { configurado: false };
    return;
  }

  const banco = window.supabase.createClient(URL_BANCO, CHAVE_PUBLICA, {
    auth: {
      storage: window.sessionStorage, // a sessão some ao fechar o navegador (como já era no site)
      persistSession: true,
      autoRefreshToken: true,
    },
  });

  /* ---------- login ---------- */
  async function entrar(email, senha) {
    let error;
    try {
      ({ error } = await banco.auth.signInWithPassword({ email, password: senha }));
    } catch {
      return { ok: false, motivo: "rede" };
    }
    if (error) {
      if (error.code === "email_not_confirmed") return { ok: false, motivo: "confirmar" };
      return { ok: false, motivo: error.status === 400 ? "credenciais" : "rede" };
    }

    // três casos diferentes (antes tudo virava "não liberado"): erro ao ler o perfil,
    // conta sem perfil e perfil desativado
    const { perfil, erro } = await lerPerfil();
    if (erro || !perfil || !perfil.ativo) {
      await banco.auth.signOut();
      if (erro) console.error("[VelozDB] erro ao ler o perfil:", erro);
      return { ok: false, motivo: erro ? "perfil-erro" : !perfil ? "sem-perfil" : "inativo", detalhe: erro ? erro.message || String(erro) : "" };
    }
    return { ok: true, perfil };
  }

  async function lerPerfil() {
    const {
      data: { user },
    } = await banco.auth.getUser();
    if (!user) return { perfil: null, erro: null };
    const { data, error } = await banco
      .from("perfis")
      .select("id, nome, papel, ativo, empresa_id")
      .eq("id", user.id)
      .maybeSingle();
    return { perfil: data ? { ...data, email: user.email } : null, erro: error || null };
  }
  async function meuPerfil() {
    return (await lerPerfil()).perfil;
  }

  async function sair() {
    await banco.auth.signOut();
  }

  /* ---------- rastreio público (função rastrear da Etapa 7) ---------- */
  async function rastrear(codigo) {
    const { data, error } = await banco.rpc("rastrear", { p_codigo: codigo });
    if (error) throw error;
    return (data && data[0]) || null;
  }

  /* ---------- dados do portal ----------
     As telas do portal são síncronas (leem /js/manifestos.js ao carregar). Por isso os dados do
     banco ficam numa cópia na sessão ("velozlog:banco"): o login preenche antes de abrir o portal,
     e cada tela do portal atualiza em segundo plano (se mudou, recarrega a tela uma vez). */
  const CHAVE_CACHE = "velozlog:banco";

  async function sincronizar() {
    const perfil = await meuPerfil();
    if (!perfil || !perfil.ativo) return null;
    const lista = (r) => (r && !r.error && Array.isArray(r.data) ? r.data : []);
    const [rem, col, ev, comp, emp, oc, and, vei, mot, fat, itens, tel] = await Promise.all([
      banco.from("remessas").select("*").order("criado_em", { ascending: false }),
      banco.from("coletas").select("*").order("criado_em", { ascending: false }), // existe depois da Etapa 8
      banco.from("eventos_remessa").select("remessa_id, titulo, local, texto, tipo, ocorrido_em").order("ocorrido_em", { ascending: false }),
      banco.from("comprovantes_entrega").select("remessa_id, recebedor_nome, recebido_em, latitude, longitude"),
      perfil.empresa_id
        ? banco.from("empresas").select("*").eq("id", perfil.empresa_id).maybeSingle()
        : Promise.resolve({ data: null }),
      banco.from("ocorrencias").select("*").order("criado_em", { ascending: false }), // existe depois da Etapa 9
      // andamento lançado pela equipe (Etapa 10): vira a linha do tempo do rastreio
      banco.from("andamentos").select("tipo, codigo, remessa_id, coleta_id, etapa, titulo, local, obs, ocorrido_em").order("ocorrido_em", { ascending: false }),
      // frota e motoristas (Etapa 11): só a equipe enxerga — o cliente recebe lista vazia
      banco.from("veiculos").select("id, placa, tipo, modelo, carroceria, capacidade_kg, ativo").eq("ativo", true).order("placa"),
      banco.from("motoristas").select("id, nome, cnh_categoria, telefone, veiculo_id, ativo").eq("ativo", true).order("nome"),
      // faturas (Etapa 13): cliente vê as dele; equipe/admin, todas
      banco.from("faturas").select("*").neq("status", "cancelada").order("periodo_inicio", { ascending: false }),
      banco.from("fatura_itens").select("fatura_id, remessa_id, valor"),
      // telemetria: veículos, carga e últimas posições (equipe: todos; cliente: os que levam cargas dele)
      banco.rpc("telemetria_frota"),
    ]);
    if (rem.error) throw rem.error; // sem remessas não dá para montar o portal
    const dados = {
      perfil,
      empresa: emp.data || null,
      remessas: lista(rem),
      coletas: lista(col),
      eventos: lista(ev),
      comprovantes: lista(comp),
      ocorrencias: lista(oc),
      andamentos: lista(and),
      veiculos: lista(vei),
      motoristas: lista(mot),
      faturas: lista(fat),
      faturaItens: lista(itens),
      telemetria: tel && !tel.error && Array.isArray(tel.data) ? tel.data : [],
    };
    let mudou = true;
    try {
      const antes = sessionStorage.getItem(CHAVE_CACHE);
      const agora = JSON.stringify(dados);
      mudou = !antes || JSON.stringify(JSON.parse(antes).dados) !== agora;
      sessionStorage.setItem(CHAVE_CACHE, JSON.stringify({ em: Date.now(), dados }));
    } catch {
      mudou = false; // sem sessionStorage: as telas usam a demonstração (e nunca recarregam em loop)
    }
    return { dados, mudou };
  }

  // gravações do cliente (funções do banco: geram o código e checam a empresa do perfil)
  async function solicitarRemessa(p) {
    const { data, error } = await banco.rpc("solicitar_remessa", { p });
    if (error) throw error;
    await sincronizar();
    return data;
  }
  async function solicitarColeta(p) {
    const { data, error } = await banco.rpc("solicitar_coleta", { p });
    if (error) throw error;
    await sincronizar();
    return data;
  }

  // ocorrências: o banco gera o protocolo e valida as etapas; devolvem a linha gravada
  async function registrarOcorrencia(p) {
    const { data, error } = await banco.rpc("registrar_ocorrencia", { p });
    if (error) throw error;
    return data;
  }
  async function tratarOcorrencia(protocolo, estado, extra = {}) {
    const { data, error } = await banco.rpc("tratar_ocorrencia", { p_protocolo: protocolo, p_estado: estado, p_extra: extra });
    if (error) throw error;
    return data;
  }

  // EQUIPE: lança a próxima etapa do andamento de um pedido (VLZ) ou devolução (COL).
  // O banco só aceita a etapa seguinte e só de quem é da equipe.
  async function lancarAndamento(codigo, etapa, extra = {}) {
    const { data, error } = await banco.rpc("lancar_andamento", { p_codigo: codigo, p_etapa: etapa, p_extra: extra });
    if (error) throw error;
    await sincronizar();
    return data;
  }

  /* ---------- mensagem clara para qualquer recusa do banco ---------- */
  function mensagem(erro) {
    if (!erro) return "Não foi possível concluir agora. Tente de novo em instantes.";
    const texto = String(erro.message || erro.details || erro);
    if (erro.code === "54000") return texto; // limite por hora (a própria mensagem explica)
    if (erro.code === "23505") return "Já existe um cadastro com esses dados.";
    if (erro.code === "23514") {
      // diz QUAL regra do banco barrou (ex.: empresas_cnpj_check): facilita achar o campo
      const regra = (/constraint "([^"]+)"/.exec(texto) || [])[1];
      return `Algum campo está em um formato não aceito pelo banco${regra ? ` (regra: ${regra})` : ""}. Confira os dados e tente de novo.`;
    }
    if (erro.code === "42501" || /row-level security|permission denied/i.test(texto)) return "Sem permissão para esta ação.";
    if (erro.code === "P0001") return texto; // regras do VelozLog (mensagens em português)
    if (/fetch|network|failed to fetch|load failed/i.test(texto)) return "Sem conexão com o servidor. Confira a internet e tente de novo.";
    return texto;
  }

  /* ---------- ADMINISTRAÇÃO (só o admin: o banco confere com private.eh_admin) ---------- */
  const resposta = ({ data, error }) => {
    if (error) throw error;
    return data;
  };
  const admin = {
    listarUsuarios: async () => resposta(await banco.rpc("admin_listar_usuarios")),
    criarUsuario: async (p) => resposta(await banco.rpc("admin_criar_usuario", { p })),
    atualizarUsuario: async (id, p) => resposta(await banco.rpc("admin_atualizar_usuario", { p_id: id, p })),
    definirSenha: async (id, senha) => resposta(await banco.rpc("admin_definir_senha", { p_id: id, p_senha: senha })),
    // faturamento
    gerarFaturas: async (inicio, fim) => resposta(await banco.rpc("gerar_faturas", { p_inicio: inicio, p_fim: fim })),
    atualizarFatura: async (id, acao) => resposta(await banco.rpc("atualizar_fatura", { p_id: id, p_acao: acao })),
    // relatórios: lê a tabela inteira em páginas de 1.000 (limite do servidor por consulta)
    listarTodos: async (tabela, colunas = "*", ordem = "criado_em") => {
      const todas = [];
      for (let de = 0; ; de += 1000) {
        const pagina = resposta(await banco.from(tabela).select(colunas).order(ordem, { ascending: false }).range(de, de + 999));
        todas.push(...pagina);
        if (pagina.length < 1000 || todas.length >= 50000) return todas;
      }
    },
    // tabelas de cadastro: empresas (clientes), veiculos e motoristas
    listar: async (tabela, ordem) => resposta(await banco.from(tabela).select("*").order(ordem || "criado_em", { ascending: !!ordem })),
    inserir: async (tabela, linha) => resposta(await banco.from(tabela).insert(linha).select().single()),
    atualizar: async (tabela, id, campos) => resposta(await banco.from(tabela).update(campos).eq("id", id).select().single()),
    // integração com ERP (API REST): chaves e webhook de cada cliente — supabase/12-api-integracao-erp.sql
    api: {
      listar: async (empresa) => resposta(await banco.rpc("admin_api_listar", { p_empresa: empresa })),
      gerarChave: async (empresa, nome) => resposta(await banco.rpc("admin_api_gerar_chave", { p_empresa: empresa, p_nome: nome })),
      revogar: async (id) => resposta(await banco.rpc("admin_api_revogar", { p_id: id })),
      webhook: async (empresa, url, ativo, novoSegredo) =>
        resposta(await banco.rpc("admin_api_webhook", { p_empresa: empresa, p_url: url, p_ativo: ativo, p_novo_segredo: novoSegredo })),
      testarWebhook: async (empresa) => resposta(await banco.rpc("admin_api_testar_webhook", { p_empresa: empresa })),
    },
  };
  // endereço da API REST para os ERPs (Edge Function "api")
  const URL_API = `${URL_BANCO}/functions/v1/api/v1`;

  // o próprio usuário troca a senha (confere a atual antes: evita troca numa sessão esquecida aberta)
  async function alterarSenha(atual, nova) {
    const { data: { user } } = await banco.auth.getUser();
    if (!user) throw new Error("Sessão expirada. Entre de novo.");
    const conferida = await banco.auth.signInWithPassword({ email: user.email, password: atual });
    if (conferida.error) throw Object.assign(new Error("A senha atual não confere."), { code: "senha_atual" });
    const { error } = await banco.auth.updateUser({ password: nova });
    if (error) throw error;
  }

  // rastreio sem login (página inicial e página de rastreio): só dados seguros da carga
  async function rastreioPublico(codigo) {
    const { data, error } = await banco.rpc("rastreio_publico", { p_codigo: codigo });
    if (error) throw error;
    return data || null;
  }

  window.VelozDB = {
    configurado: true, banco, entrar, sair, meuPerfil, rastrear, rastreioPublico, sincronizar,
    solicitarRemessa, solicitarColeta, registrarOcorrencia, tratarOcorrencia, lancarAndamento, admin, mensagem, alterarSenha, CHAVE_CACHE,
    URL_API,
  };

  /* ---------- telas do portal: atualiza os dados em segundo plano ---------- */
  let logadoNoBanco = false;
  try {
    const s = JSON.parse(sessionStorage.getItem("velozlog:sessao") || "null");
    logadoNoBanco = !!(s && s.perfil);
  } catch {
    /* ignora */
  }
  if (logadoNoBanco) {
    sincronizar()
      .then((r) => {
        if (!r) {
          // sessão do banco expirou ou o acesso foi desativado: volta para o login
          sessionStorage.removeItem("velozlog:sessao");
          sessionStorage.removeItem(CHAVE_CACHE);
          if (document.body.classList.contains("pt-corpo")) location.replace("/login.html");
          return;
        }
        // só as telas do portal recarregam (a simulação de frete não perde o que foi digitado)
        if (r.mudou && document.body.classList.contains("pt-corpo")) location.reload();
      })
      .catch((e) => console.warn("[VelozDB] não foi possível atualizar os dados do portal:", e.message || e));
  }
})();
