/* VelozLog — ADMINISTRAÇÃO (portal-admin.html) • só o ADMIN
   Abas: Usuários (login + papel + empresa) · Clientes B2B (empresas) · Frota (caminhões) · Motoristas.
   Tudo grava direto no banco (Supabase): /js/banco.js → VelozDB.admin.
   As permissões de verdade ficam no banco (funções admin_… e regras RLS com private.eh_admin):
   esconder a tela é só conveniência. */
(() => {
  "use strict";

  const DB = window.VelozDB;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) =>
    String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const avisar = (t, m) => window.VelozPortal && window.VelozPortal.avisar(t, m);
  const digitos = (t) => String(t ?? "").replace(/\D/g, "");

  const vazio = $("#ad-vazio");
  if (!DB || !DB.configurado || !DB.admin) {
    vazio.hidden = false;
    vazio.textContent = "A administração precisa do banco conectado. Recarregue a página e entre de novo no portal.";
    return;
  }

  /* ---------- formatos ---------- */
  const formatarCnpj = (t) => {
    const d = digitos(t).slice(0, 14);
    return d
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  };
  const formatarCpf = (t) =>
    digitos(t).slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  const formatarTelefone = (t) => {
    const d = digitos(t).slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
  };
  const MASCARAS = {
    cnpj: formatarCnpj,
    cpf: (t) => (String(t).includes("*") ? t : formatarCpf(t)), // CPFs de exemplo vêm mascarados
    telefone: formatarTelefone,
    placa: (t) => String(t).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 8),
  };
  const dataBr = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—");
  const dataHoraBr = (d) => {
    if (!d) return "Nunca acessou";
    const x = new Date(d);
    return `${x.toLocaleDateString("pt-BR")} • ${x.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  };
  const milhar = (n) => Number(n).toLocaleString("pt-BR");

  function cnpjValido(t) {
    const d = digitos(t);
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    const dv = (base) => {
      let soma = 0;
      let peso = base.length - 7;
      for (const n of base) {
        soma += Number(n) * peso--;
        if (peso < 2) peso = 9;
      }
      const r = soma % 11;
      return r < 2 ? 0 : 11 - r;
    };
    const d1 = dv(d.slice(0, 12));
    return d.endsWith(`${d1}${dv(d.slice(0, 12) + d1)}`);
  }

  /* ---------- dados ---------- */
  const estado = {
    aba: "usuarios",
    dados: { usuarios: [], clientes: [], frota: [], motoristas: [] },
    erros: {},
  };
  const clientePorId = (id) => estado.dados.clientes.find((c) => c.id === id);
  const veiculoPorId = (id) => estado.dados.frota.find((v) => v.id === id);

  const STATUS = (ativo) =>
    ativo ? '<span class="gs-status gs-status-entregue">Ativo</span>' : '<span class="gs-status gs-status-ocorrencia">Inativo</span>';
  const PAPEL = { admin: "Administrador", equipe: "Equipe de operação", atendente: "Atendente VelozLog", cliente: "Cliente B2B" };
  // o que cada papel pode fazer (aparece embaixo do campo Papel ao escolher)
  const DESCRICAO_PAPEL = {
    cliente:
      "Vê só a empresa dele: cargas, rastreio, coletas, faturas e canhotos. Pode simular frete, gerar pedido, solicitar coleta e devolução, registrar ocorrência e cancelar a que abriu por engano. Não vê outras empresas nem lança andamento.",
    atendente:
      "Atendimento VelozLog: vê as cargas de todos os clientes, lança o andamento (NF, veículo, despacho, entrega…) e trata ocorrências. Não acessa a Administração.",
    equipe:
      "Operação / Torre de Controle: as mesmas permissões do atendente (todas as cargas, andamento e ocorrências), voltada a quem opera a frota. Não acessa a Administração.",
    admin:
      "Acesso total: tudo da equipe + Administração (usuários e permissões, clientes, frota, motoristas, faturamento, relatórios e auditoria). Dê só a quem realmente administra o sistema.",
  };
  const ICONE_EDITAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>';
  const ICONE_API = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14" /></svg>';
  const ICONE_CHAVE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></svg>';
  const botaoEditar = (id) => `<button type="button" class="gs-acao" data-ad-editar="${esc(id)}">${ICONE_EDITAR}Editar</button>`;

  // validade da CNH: vencida (vermelho) ou vencendo em até 30 dias (âmbar)
  function situacaoCnh(validade) {
    if (!validade) return "";
    const dias = Math.round((new Date(`${validade}T12:00:00`) - new Date()) / 86400000);
    if (dias < 0) return "vencida";
    if (dias <= 30) return "vencendo";
    return "";
  }

  /* ---------- cada cadastro ---------- */
  const TIPOS_VEICULO = ["Utilitário", "VUC", "Toco", "Truck", "Bitruck", "Carreta", "Carreta LS", "Bitrem", "Rodotrem"];
  const CARROCERIAS = ["Baú", "Sider", "Graneleiro", "Refrigerado", "Prancha", "Tanque", "Basculante", "Porta-contêiner"];

  const ENTIDADES = {
    usuarios: {
      novo: "Novo usuário",
      buscaTexto: (u) => [u.nome, u.email, u.empresa, PAPEL[u.papel]].join(" "),
      ativo: (u) => u.ativo,
      colunas: ["Usuário", "Papel", "Empresa", "Último acesso", "Situação", ""],
      linha: (u) => [
        `<strong>${esc(u.nome)}</strong><small>${esc(u.email)}</small>`,
        `<span class="ad-papel ad-papel-${esc(u.papel)}">${esc(PAPEL[u.papel] || u.papel)}</span>`,
        u.papel === "cliente" ? `<strong>${esc(u.empresa || "—")}</strong>` : '<small>VelozLog (acesso interno)</small>',
        `<small>${esc(dataHoraBr(u.ultimo_acesso))}</small>`,
        STATUS(u.ativo),
        `<div class="ad-acoes">${botaoEditar(u.id)}<button type="button" class="gs-acao" data-ad-senha="${esc(u.id)}">${ICONE_CHAVE}Nova senha</button></div>`,
      ],
      campos: (u) => [
        { nome: "nome", rotulo: "Nome completo", obrigatorio: true, valor: u && u.nome !== "(sem perfil)" ? u.nome : "", largo: true },
        ...(u
          ? []
          : [
              { nome: "email", rotulo: "E-mail de acesso", tipo: "email", obrigatorio: true, dica: "É o login do portal." },
              { nome: "senha", rotulo: "Senha inicial", tipo: "password", obrigatorio: true, dica: "Mínimo de 8 caracteres. Passe à pessoa por um canal seguro." },
            ]),
        {
          nome: "papel",
          rotulo: "Papel (o que a pessoa pode fazer no portal)",
          tipo: "select",
          obrigatorio: true,
          largo: true,
          valor: u ? u.papel : "cliente",
          opcoes: [
            ["cliente", "Cliente B2B (usuário da empresa contratante)"],
            ["atendente", "Atendente VelozLog (atendimento ao cliente)"],
            ["equipe", "Equipe de operação VelozLog (Torre de Controle)"],
            ["admin", "Administrador do sistema"],
          ],
          dicaDe: (v) => DESCRICAO_PAPEL[v.papel] || "",
        },
        {
          nome: "empresa_id",
          rotulo: "Empresa (cliente)",
          tipo: "select",
          valor: u ? u.empresa_id || "" : "",
          opcoes: () => [["", "Selecione a empresa…"], ...estado.dados.clientes.filter((c) => c.ativo).map((c) => [c.id, c.nome_fantasia || c.razao_social])],
          mostrarSe: (v) => v.papel === "cliente",
          obrigatorioSe: (v) => v.papel === "cliente",
        },
        { nome: "ativo", rotulo: "Acesso liberado (ativo)", tipo: "checkbox", valor: u ? u.ativo : true },
      ],
      salvar: (v, u) =>
        u
          ? DB.admin.atualizarUsuario(u.id, { nome: v.nome, papel: v.papel, empresa_id: v.empresa_id || null, ativo: v.ativo })
          : DB.admin.criarUsuario({ nome: v.nome, email: v.email, senha: v.senha, papel: v.papel, empresa_id: v.empresa_id || null, ativo: v.ativo }),
    },

    clientes: {
      novo: "Novo cliente",
      tabela: "empresas",
      buscaTexto: (c) => [c.razao_social, c.nome_fantasia, c.cnpj, digitos(c.cnpj), c.email].join(" "),
      ativo: (c) => c.ativo,
      colunas: ["Cliente", "CNPJ", "Contato", "Usuários", "Situação", ""],
      linha: (c) => {
        const usuarios = estado.dados.usuarios.filter((u) => u.empresa_id === c.id);
        return [
          `<strong>${esc(c.nome_fantasia || c.razao_social)}</strong><small>${esc(c.razao_social)}</small>`,
          `<span class="ad-mono">${esc(formatarCnpj(c.cnpj))}</span>`,
          `<strong>${esc(c.email || "—")}</strong><small>${esc(c.telefone || "")}</small>`,
          `<strong>${usuarios.length}</strong><small>${usuarios.filter((u) => u.ativo).length} ativo(s)</small>`,
          STATUS(c.ativo),
          `<div class="ad-acoes">${botaoEditar(c.id)}<button type="button" class="gs-acao" data-ad-api="${esc(c.id)}" title="Chaves de API e webhook do ERP deste cliente">${ICONE_API}API</button></div>`,
        ];
      },
      campos: (c) => [
        { nome: "razao_social", rotulo: "Razão social", obrigatorio: true, valor: c && c.razao_social, largo: true },
        { nome: "nome_fantasia", rotulo: "Nome fantasia", valor: c && c.nome_fantasia },
        { nome: "cnpj", rotulo: "CNPJ", obrigatorio: true, mascara: "cnpj", valor: c && c.cnpj, validar: (t) => cnpjValido(t) || "CNPJ inválido (confira os 14 números)." },
        { nome: "email", rotulo: "E-mail do contato", tipo: "email", valor: c && c.email },
        { nome: "telefone", rotulo: "Telefone", mascara: "telefone", valor: c && c.telefone },
        {
          nome: "sla_contratado",
          rotulo: "SLA contratado (%)",
          tipo: "number",
          valor: c && c.sla_contratado,
          dica: "Meta de entregas no prazo do contrato (ex.: 98,5). Aparece na Visão Geral do cliente.",
          validar: (n) => (n >= 50 && n <= 100) || "Entre 50 e 100.",
        },
        { nome: "tabela_frete", rotulo: "Tabela de frete negociada", valor: c && c.tabela_frete, dica: "Código da tabela do contrato (ex.: SP-SUL-2026.B)." },
        { nome: "ativo", rotulo: "Cliente ativo", tipo: "checkbox", valor: c ? c.ativo : true },
      ],
      dados: (v) => ({
        razao_social: v.razao_social,
        nome_fantasia: v.nome_fantasia || null,
        cnpj: digitos(v.cnpj), // o banco guarda só os 14 números (regra empresas_cnpj_check)
        email: v.email || null,
        telefone: v.telefone || null,
        sla_contratado: v.sla_contratado ? Number(String(v.sla_contratado).replace(",", ".")) : null,
        tabela_frete: v.tabela_frete || null,
        ativo: v.ativo,
      }),
    },

    frota: {
      novo: "Novo caminhão",
      tabela: "veiculos",
      buscaTexto: (x) => [x.placa, x.tipo, x.modelo, x.carroceria, x.rastreador].join(" "),
      ativo: (x) => x.ativo,
      colunas: ["Veículo", "Tipo", "Capacidade", "Rastreador", "Motorista habitual", "Situação", ""],
      linha: (x) => {
        const mot = estado.dados.motoristas.find((m) => m.veiculo_id === x.id && m.ativo);
        return [
          `<strong class="ad-mono">${esc(x.placa)}</strong><small>${esc([x.modelo, x.ano].filter(Boolean).join(" • ") || "—")}</small>`,
          `<strong>${esc(x.tipo)}</strong><small>${esc(x.carroceria || "")}</small>`,
          `<strong>${x.capacidade_kg ? milhar(x.capacidade_kg) + " kg" : "—"}</strong><small>${x.capacidade_m3 ? milhar(x.capacidade_m3) + " m³" : ""}</small>`,
          `<span class="ad-mono">${esc(x.rastreador || "—")}</span>`,
          mot ? `<strong>${esc(mot.nome)}</strong><small>${esc(mot.telefone || "")}</small>` : "<small>Sem motorista fixo</small>",
          STATUS(x.ativo),
          `<div class="ad-acoes">${botaoEditar(x.id)}</div>`,
        ];
      },
      campos: (x) => [
        {
          nome: "placa",
          rotulo: "Placa",
          obrigatorio: true,
          mascara: "placa",
          valor: x && x.placa,
          validar: (t) => /^[A-Z]{2,3}-?\d[A-Z0-9]\d{1,2}$/.test(t) || "Placa inválida (ex.: ABC-1D23 ou ABC-1234).",
        },
        { nome: "tipo", rotulo: "Tipo", tipo: "select", obrigatorio: true, valor: x ? x.tipo : "Truck", opcoes: TIPOS_VEICULO.map((t) => [t, t]) },
        { nome: "modelo", rotulo: "Modelo", valor: x && x.modelo, dica: "Ex.: Scania R450 6x2" },
        { nome: "ano", rotulo: "Ano", tipo: "number", valor: x && x.ano, validar: (t) => !t || (t >= 1980 && t <= 2100) || "Ano inválido." },
        { nome: "carroceria", rotulo: "Carroceria", tipo: "select", valor: x ? x.carroceria || "" : "Baú", opcoes: [["", "—"], ...CARROCERIAS.map((t) => [t, t])] },
        { nome: "capacidade_kg", rotulo: "Capacidade (kg)", tipo: "number", valor: x && x.capacidade_kg },
        { nome: "capacidade_m3", rotulo: "Capacidade (m³)", tipo: "number", valor: x && x.capacidade_m3 },
        { nome: "rastreador", rotulo: "Rastreador / telemetria", valor: x && x.rastreador, dica: "ID do equipamento (ex.: SAT-77120)." },
        { nome: "ativo", rotulo: "Veículo em operação (ativo)", tipo: "checkbox", valor: x ? x.ativo : true },
      ],
      dados: (v) => ({
        placa: v.placa,
        tipo: v.tipo,
        modelo: v.modelo || null,
        ano: v.ano ? Number(v.ano) : null,
        carroceria: v.carroceria || null,
        capacidade_kg: v.capacidade_kg ? Number(v.capacidade_kg) : null,
        capacidade_m3: v.capacidade_m3 ? Number(v.capacidade_m3) : null,
        rastreador: v.rastreador || null,
        ativo: v.ativo,
      }),
    },

    motoristas: {
      novo: "Novo motorista",
      tabela: "motoristas",
      buscaTexto: (m) => [m.nome, m.cpf, digitos(m.cpf), m.telefone, m.cnh_numero].join(" "),
      ativo: (m) => m.ativo,
      colunas: ["Motorista", "CPF", "CNH", "Veículo", "Situação", ""],
      linha: (m) => {
        const v = veiculoPorId(m.veiculo_id);
        const cnh = situacaoCnh(m.cnh_validade);
        return [
          `<strong>${esc(m.nome)}</strong><small>${esc(m.telefone || "")}</small>`,
          `<span class="ad-mono">${esc(m.cpf)}</span>`,
          `<strong>Categoria ${esc(m.cnh_categoria || "—")}</strong><small class="${cnh === "vencida" ? "ad-vencido" : cnh === "vencendo" ? "ad-alerta" : ""}">${
            cnh === "vencida" ? "Vencida em " : "Válida até "
          }${esc(dataBr(m.cnh_validade))}</small>`,
          v ? `<strong class="ad-mono">${esc(v.placa)}</strong><small>${esc(v.tipo)}</small>` : "<small>Sem veículo fixo</small>",
          STATUS(m.ativo),
          `<div class="ad-acoes">${botaoEditar(m.id)}</div>`,
        ];
      },
      campos: (m) => [
        { nome: "nome", rotulo: "Nome completo", obrigatorio: true, valor: m && m.nome, largo: true },
        {
          nome: "cpf",
          rotulo: "CPF",
          obrigatorio: true,
          mascara: "cpf",
          valor: m && m.cpf,
          validar: (t) => String(t).includes("*") || digitos(t).length === 11 || "CPF com 11 números.",
        },
        { nome: "telefone", rotulo: "Telefone", mascara: "telefone", valor: m && m.telefone },
        { nome: "cnh_numero", rotulo: "Número da CNH", valor: m && m.cnh_numero },
        { nome: "cnh_categoria", rotulo: "Categoria da CNH", tipo: "select", valor: m ? m.cnh_categoria || "" : "E", opcoes: [["", "—"], ["B", "B"], ["C", "C"], ["D", "D"], ["E", "E"]] },
        { nome: "cnh_validade", rotulo: "Validade da CNH", tipo: "date", valor: m && m.cnh_validade },
        {
          nome: "veiculo_id",
          rotulo: "Veículo habitual",
          tipo: "select",
          valor: m ? m.veiculo_id || "" : "",
          opcoes: () => [["", "Sem veículo fixo"], ...estado.dados.frota.filter((v) => v.ativo).map((v) => [v.id, `${v.placa} • ${v.tipo}`])],
        },
        { nome: "ativo", rotulo: "Motorista ativo", tipo: "checkbox", valor: m ? m.ativo : true },
      ],
      dados: (v) => ({
        nome: v.nome,
        cpf: v.cpf,
        telefone: v.telefone || null,
        cnh_numero: v.cnh_numero || null,
        cnh_categoria: v.cnh_categoria || null,
        cnh_validade: v.cnh_validade || null,
        veiculo_id: v.veiculo_id || null,
        ativo: v.ativo,
      }),
    },
  };

  /* ---------- carregar ---------- */
  async function carregarTudo() {
    const [u, c, f, m] = await Promise.allSettled([
      DB.admin.listarUsuarios(),
      DB.admin.listar("empresas", "razao_social"),
      DB.admin.listar("veiculos", "placa"),
      DB.admin.listar("motoristas", "nome"),
    ]);
    const pegar = (r, chave) => {
      estado.erros[chave] = r.status === "rejected" ? r.reason : null;
      return r.status === "fulfilled" && Array.isArray(r.value) ? r.value : [];
    };
    estado.dados = { usuarios: pegar(u, "usuarios"), clientes: pegar(c, "clientes"), frota: pegar(f, "frota"), motoristas: pegar(m, "motoristas") };
    try {
      estado.faturas = await DB.admin.listarTodos("faturas", "*", "periodo_inicio");
      estado.erros.faturamento = null;
    } catch (erro) {
      estado.faturas = [];
      estado.erros.faturamento = erro;
    }
    mostrarIndicadores();
    mostrarLista();
  }

  function mostrarIndicadores() {
    const { usuarios, clientes, frota, motoristas } = estado.dados;
    const ativos = (l) => l.filter((x) => x.ativo);
    const contar = (...papeis) => ativos(usuarios).filter((u) => papeis.includes(u.papel)).length;
    $("#ad-kpi-usuarios").textContent = ativos(usuarios).length;
    $("#ad-kpi-usuarios-pe").textContent = `${contar("admin")} admin • ${contar("equipe", "atendente")} equipe • ${contar("cliente")} clientes`;
    $("#ad-kpi-clientes").textContent = ativos(clientes).length;
    $("#ad-kpi-clientes-pe").textContent = `${clientes.filter((c) => usuarios.some((u) => u.empresa_id === c.id && u.ativo)).length} com acesso ao portal`;
    $("#ad-kpi-frota").textContent = ativos(frota).length;
    const toneladas = ativos(frota).reduce((t, v) => t + (Number(v.capacidade_kg) || 0), 0) / 1000;
    $("#ad-kpi-frota-pe").textContent = `${milhar(Math.round(toneladas))} t de capacidade total`;
    $("#ad-kpi-motoristas").textContent = ativos(motoristas).length;
    const cnh = ativos(motoristas).filter((x) => situacaoCnh(x.cnh_validade)).length;
    $("#ad-kpi-motoristas-pe").textContent = cnh ? `${cnh} CNH vencida(s) ou vencendo em 30 dias` : "Todas as CNH em dia";
    Object.keys(estado.dados).forEach((k) => {
      const el = $(`[data-num="${k}"]`);
      if (el) el.textContent = ativos(estado.dados[k]).length;
    });
    const numFat = $('[data-num="faturamento"]');
    if (numFat) numFat.textContent = (estado.faturas || []).filter((x) => x.status === "aberta").length;
  }

  /* ---------- lista da aba ---------- */
  function mostrarLista() {
    const ent = ENTIDADES[estado.aba];
    // abas extras (Faturamento e Relatórios) têm painel próprio
    const extra = !ent;
    $(".ad-painel").hidden = extra;
    $("#ad-novo").hidden = extra;
    $("#ad-faturamento").hidden = estado.aba !== "faturamento";
    $("#ad-relatorios").hidden = estado.aba !== "relatorios";
    if (estado.aba === "faturamento") return mostrarFaturamento();
    if (estado.aba === "relatorios") return montarRelatorios();
    const termo = $("#ad-busca").value.trim().toLowerCase();
    const comInativos = $("#ad-inativos").checked;
    const lista = estado.dados[estado.aba].filter(
      (x) => (comInativos || ent.ativo(x)) && (!termo || ent.buscaTexto(x).toLowerCase().includes(termo)),
    );
    $("#ad-novo-texto").textContent = ent.novo;
    $("#ad-cabecalho").innerHTML = `<tr>${ent.colunas.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>`;
    $("#ad-linhas").innerHTML = lista
      .map((x) => `<tr class="${ent.ativo(x) ? "" : "ad-inativa"}">${ent.linha(x).map((c) => `<td>${c}</td>`).join("")}</tr>`)
      .join("");

    const erro = estado.erros[estado.aba];
    vazio.hidden = lista.length > 0;
    vazio.textContent = erro
      ? `Não foi possível carregar: ${erro.message || erro}. Confira se o SQL 07 (supabase/07-administracao.sql) foi rodado e se você é administrador.`
      : termo
        ? `Nada encontrado com "${$("#ad-busca").value.trim()}".`
        : `Nenhum cadastro ${comInativos ? "" : "ativo "}ainda. Use "${ent.novo}".`;
  }

  // abas
  $("#ad-abas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-aba]");
    if (!b) return;
    estado.aba = b.dataset.aba;
    $$("#ad-abas [data-aba]").forEach((x) => {
      const sel = x === b;
      x.setAttribute("aria-selected", String(sel));
      x.tabIndex = sel ? 0 : -1;
    });
    $("#ad-busca").value = "";
    mostrarLista();
  });
  $("#ad-busca").addEventListener("input", mostrarLista);
  $("#ad-inativos").addEventListener("change", mostrarLista);
  $("#ad-atualizar").addEventListener("click", async () => {
    await carregarTudo();
    avisar("Cadastros atualizados", "Os dados foram lidos de novo do banco.");
  });

  /* ---------- FATURAMENTO ---------- */
  const moedaBr = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const hojeIso = () => new Date().toISOString().slice(0, 10);
  const nomeCliente = (id) => {
    const c = estado.dados.clientes.find((x) => x.id === id);
    return c ? c.nome_fantasia || c.razao_social : "—";
  };
  function situacaoFatura(x) {
    if (x.status !== "aberta") return x.status;
    return x.vencimento < hojeIso() ? "vencida" : "aberta";
  }
  const ROTULO_FAT = { aberta: "Em aberto", vencida: "Vencida", liquidada: "Liquidada", cancelada: "Cancelada" };
  const CLASSE_FAT = { aberta: "gs-status-transito", vencida: "gs-status-ocorrencia", liquidada: "gs-status-entregue", cancelada: "gs-status-coleta" };

  // período padrão: a última quinzena já fechada
  (function periodoPadrao() {
    const h = new Date();
    let de;
    let ate;
    if (h.getDate() > 15) {
      de = new Date(h.getFullYear(), h.getMonth(), 1);
      ate = new Date(h.getFullYear(), h.getMonth(), 15);
    } else {
      de = new Date(h.getFullYear(), h.getMonth() - 1, 16);
      ate = new Date(h.getFullYear(), h.getMonth(), 0);
    }
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    $("#ad-fat-de").value = iso(de);
    $("#ad-fat-ate").value = iso(ate);
  })();

  function mostrarFaturamento() {
    const todas = estado.faturas || [];
    const filtro = $("#ad-fat-status").value;
    const lista = todas.filter((x) => filtro === "todas" || situacaoFatura(x) === filtro);
    const liquido = (l) => l.reduce((s, x) => s + Number(x.valor) - Number(x.irrf), 0);
    const mes = hojeIso().slice(0, 7);
    $("#ad-fat-resumo").innerHTML = [
      ["Em aberto", liquido(todas.filter((x) => situacaoFatura(x) === "aberta"))],
      ["Vencido", liquido(todas.filter((x) => situacaoFatura(x) === "vencida"))],
      ["Recebido no mês", liquido(todas.filter((x) => x.status === "liquidada" && String(x.pago_em || "").slice(0, 7) === mes))],
      ["Faturas emitidas", null, todas.filter((x) => x.status !== "cancelada").length],
    ]
      .map(([k, v, n]) => `<div><small>${esc(k)}</small><strong>${v == null ? esc(n) : esc(moedaBr(v))}</strong></div>`)
      .join("");
    $("#ad-fat-linhas").innerHTML = lista
      .map((x) => {
        const s = situacaoFatura(x);
        const acoes = [
          s === "aberta" || s === "vencida" ? `<button type="button" class="gs-acao gs-acao-tratar" data-fat-acao="liquidar" data-id="${esc(x.id)}">Dar baixa</button>` : "",
          s === "liquidada" ? `<button type="button" class="gs-acao" data-fat-acao="reabrir" data-id="${esc(x.id)}">Reabrir</button>` : "",
          s === "aberta" || s === "vencida" ? `<button type="button" class="gs-acao" data-fat-acao="cancelar" data-id="${esc(x.id)}">Cancelar</button>` : "",
        ].join("");
        return `<tr class="${s === "cancelada" ? "ad-inativa" : ""}">
          <td><strong class="ad-mono">FAT-${esc(x.numero)}</strong><small class="ad-mono">${esc(x.linha_digitavel || "")}</small></td>
          <td><strong>${esc(nomeCliente(x.empresa_id))}</strong></td>
          <td><small>${esc(dataBr(x.periodo_inicio))} a ${esc(dataBr(x.periodo_fim))}</small></td>
          <td><strong>${esc(dataBr(x.vencimento))}</strong>${x.pago_em ? `<small>Pago em ${esc(dataBr(x.pago_em))}</small>` : ""}</td>
          <td><strong>${esc(moedaBr(Number(x.valor) - Number(x.irrf)))}</strong><small>Bruto ${esc(moedaBr(x.valor))} • IRRF ${esc(moedaBr(x.irrf))}</small></td>
          <td><span class="gs-status ${CLASSE_FAT[s]}">${esc(ROTULO_FAT[s])}</span></td>
          <td><div class="ad-acoes">${acoes}</div></td>
        </tr>`;
      })
      .join("");
    const vazioFat = $("#ad-fat-vazio");
    vazioFat.hidden = lista.length > 0;
    vazioFat.textContent = estado.erros.faturamento
      ? `Não foi possível carregar as faturas: ${DB.mensagem(estado.erros.faturamento)} Confira se o SQL 11 foi rodado.`
      : todas.length
        ? "Nenhuma fatura nesta situação."
        : "Nenhuma fatura emitida ainda. Escolha o período acima e clique em \"Gerar faturas\".";
  }
  $("#ad-fat-status").addEventListener("change", mostrarFaturamento);

  $("#ad-fat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const de = $("#ad-fat-de").value;
    const ate = $("#ad-fat-ate").value;
    if (!de || !ate || de > ate) return avisar("Período inválido", "Informe a data inicial e a final (a inicial antes da final).");
    const botao = $("#ad-fat-gerar");
    botao.disabled = true;
    botao.textContent = "Gerando…";
    try {
      const qtd = await DB.admin.gerarFaturas(de, ate);
      avisar(
        qtd ? `${qtd} fatura(s) gerada(s)` : "Nada a faturar",
        qtd ? "Uma por cliente, com as entregas do período. Elas já aparecem para os clientes em Faturas." : "Não há entregas com frete, ainda não faturadas, nesse período.",
      );
      await carregarTudo();
    } catch (erro) {
      avisar("Faturas não geradas", DB.mensagem(erro));
    } finally {
      botao.disabled = false;
      botao.textContent = "Gerar faturas";
    }
  });

  const PERGUNTA_FAT = {
    liquidar: "Confirmar o recebimento (baixa) desta fatura?",
    reabrir: "Reabrir esta fatura (desfazer a baixa)?",
    cancelar: "Cancelar esta fatura? As entregas dela voltam a ficar disponíveis para uma nova fatura.",
  };
  $("#ad-fat-linhas").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-fat-acao]");
    if (!b) return;
    if (!window.confirm(PERGUNTA_FAT[b.dataset.fatAcao])) return;
    b.disabled = true;
    try {
      await DB.admin.atualizarFatura(b.dataset.id, b.dataset.fatAcao);
      avisar("Fatura atualizada", "A situação já aparece para o cliente em Faturas.");
      await carregarTudo();
    } catch (erro) {
      avisar("Não foi possível atualizar", DB.mensagem(erro));
      b.disabled = false;
    }
  });

  /* ---------- RELATÓRIOS (PDF A4 e Excel) ---------- */
  let relatoriosMontados = false;
  function montarRelatorios() {
    const R = window.VelozRelatorios;
    if (!R) return;
    const sel = $("#ad-rel-cliente");
    const atual = sel.value;
    sel.innerHTML =
      '<option value="">Todos os clientes</option>' +
      estado.dados.clientes.map((c) => `<option value="${esc(c.id)}">${esc(c.nome_fantasia || c.razao_social)}</option>`).join("");
    sel.value = atual;
    if (relatoriosMontados) return;
    relatoriosMontados = true;
    const h = new Date();
    $("#ad-rel-de").value = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-01`;
    $("#ad-rel-ate").value = hojeIso();
    const ICONE_PDF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5" /></svg>';
    const ICONE_XLS = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 14h18M9 4v16" /></svg>';
    $("#ad-rel-grade").innerHTML = R.lista
      .map(
        (r) => `<article class="ad-rel-cartao">
          <h3>${esc(r.titulo)}</h3>
          <p>${esc(r.descricao)}</p>
          <div class="ad-rel-botoes">
            <button type="button" class="gs-acao gs-acao-tratar" data-rel="${r.id}" data-formato="pdf">${ICONE_PDF}PDF (A4)</button>
            <button type="button" class="gs-acao" data-rel="${r.id}" data-formato="xlsx">${ICONE_XLS}Excel</button>
          </div>
        </article>`,
      )
      .join("");
  }
  $("#ad-rel-grade").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rel]");
    if (!b) return;
    const texto = b.innerHTML;
    b.disabled = true;
    b.textContent = "Gerando…";
    try {
      const conta = window.VelozManifestos && window.VelozManifestos.conta;
      const qtd = await window.VelozRelatorios.gerar(
        b.dataset.rel,
        b.dataset.formato,
        { de: $("#ad-rel-de").value, ate: $("#ad-rel-ate").value, cliente: $("#ad-rel-cliente").value },
        {
          usuarios: estado.dados.usuarios,
          clientes: estado.dados.clientes,
          frota: estado.dados.frota,
          motoristas: estado.dados.motoristas,
          nomeCliente,
          emissor: (conta && conta.perfil && conta.perfil.nome) || "Administrador",
        },
      );
      avisar(
        "Relatório gerado",
        b.dataset.formato === "pdf"
          ? `${qtd} registro(s). Na janela de impressão, escolha "Salvar como PDF" (A4).`
          : `${qtd} registro(s). A planilha foi baixada.`,
      );
    } catch (erro) {
      avisar("Relatório não gerado", DB.mensagem(erro));
    } finally {
      b.disabled = false;
      b.innerHTML = texto;
    }
  });

  /* ---------- janela de cadastro ---------- */
  const janela = $("#ad-janela");
  const form = $("#ad-form");
  const caixaCampos = $("#ad-campos");
  const erroGeral = $("#ad-erro");
  let emEdicao = null; // { aba, item, campos, salvar }

  const abrirJanela = () => (typeof janela.showModal === "function" ? janela.showModal() : janela.setAttribute("open", ""));
  const fecharJanela = () => (typeof janela.close === "function" ? janela.close() : janela.removeAttribute("open"));

  function htmlCampo(c) {
    const id = `ad-f-${c.nome}`;
    const opc = typeof c.opcoes === "function" ? c.opcoes() : c.opcoes || [];
    const valor = c.valor ?? "";
    let entrada;
    if (c.tipo === "checkbox")
      return `<div class="gs-oc-campo gs-oc-largo" data-campo="${c.nome}">
        <label class="ad-checkbox"><input type="checkbox" id="${id}" name="${c.nome}"${c.valor ? " checked" : ""}> ${esc(c.rotulo)}</label>
      </div>`;
    if (c.tipo === "select")
      entrada = `<select id="${id}" name="${c.nome}">${opc
        .map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(valor) ? " selected" : ""}>${esc(t)}</option>`)
        .join("")}</select>`;
    else
      entrada = `<input type="${c.tipo || "text"}" id="${id}" name="${c.nome}" value="${esc(c.mascara ? MASCARAS[c.mascara](valor) : valor)}"${
        c.tipo === "password" ? ' autocomplete="new-password"' : ' autocomplete="off"'
      }>`;
    return `<div class="gs-oc-campo${c.largo ? " gs-oc-largo" : ""}" data-campo="${c.nome}">
      <label for="${id}">${esc(c.rotulo)}${c.obrigatorio || c.obrigatorioSe ? "" : " <span>(opcional)</span>"}</label>
      ${entrada}
      ${c.dica || c.dicaDe ? `<small class="ad-dica" data-dica-de="${c.nome}">${esc(c.dicaDe ? c.dicaDe({ [c.nome]: c.valor }) : c.dica)}</small>` : ""}
      <small class="gs-oc-erro" hidden></small>
    </div>`;
  }

  function valores() {
    const v = {};
    emEdicao.campos.forEach((c) => {
      const el = form.elements[c.nome];
      if (!el) return;
      v[c.nome] = c.tipo === "checkbox" ? el.checked : el.value.trim();
    });
    return v;
  }

  // campos que dependem de outros (ex.: empresa só para papel "cliente")
  function ajustarVisiveis() {
    const v = valores();
    emEdicao.campos.forEach((c) => {
      if (c.dicaDe) {
        const dica = $(`[data-dica-de="${c.nome}"]`, caixaCampos);
        if (dica) dica.textContent = c.dicaDe(v);
      }
      if (!c.mostrarSe) return;
      const caixa = $(`[data-campo="${c.nome}"]`, caixaCampos);
      if (caixa) caixa.hidden = !c.mostrarSe(v);
    });
  }

  function abrirFormulario(aba, item) {
    const ent = ENTIDADES[aba];
    const campos = ent.campos(item);
    emEdicao = {
      aba,
      item,
      campos,
      salvar: ent.salvar || ((v) => (item ? DB.admin.atualizar(ent.tabela, item.id, { ...ent.dados(v), atualizado_em: new Date().toISOString() }) : DB.admin.inserir(ent.tabela, ent.dados(v)))),
    };
    const nomes = { usuarios: "usuário", clientes: "cliente", frota: "caminhão", motoristas: "motorista" };
    $("#ad-janela-titulo").textContent = item ? `Editar ${nomes[aba]}` : ent.novo;
    $("#ad-janela-sub").textContent =
      aba === "usuarios" && item ? `Login: ${item.email}. A senha muda em "Nova senha".` : "Campos sem \"(opcional)\" são obrigatórios.";
    caixaCampos.innerHTML = campos.map(htmlCampo).join("");
    erroGeral.hidden = true;
    ajustarVisiveis();
    abrirJanela();
    const primeiro = caixaCampos.querySelector("input:not([type=checkbox]), select");
    if (primeiro) primeiro.focus();
  }

  function abrirSenha(usuario) {
    emEdicao = {
      aba: "usuarios",
      item: usuario,
      campos: [
        { nome: "senha", rotulo: "Nova senha", tipo: "password", obrigatorio: true, dica: "Mínimo de 8 caracteres." },
        { nome: "confirmar", rotulo: "Repita a nova senha", tipo: "password", obrigatorio: true },
      ],
      salvar: (v) => DB.admin.definirSenha(usuario.id, v.senha),
      validarTudo: (v) => (v.senha !== v.confirmar ? { confirmar: "As senhas não conferem." } : null),
    };
    $("#ad-janela-titulo").textContent = "Definir nova senha";
    $("#ad-janela-sub").textContent = `${usuario.nome} • ${usuario.email}`;
    caixaCampos.innerHTML = emEdicao.campos.map(htmlCampo).join("");
    erroGeral.hidden = true;
    abrirJanela();
    caixaCampos.querySelector("input").focus();
  }

  // máscaras e dependências enquanto digita
  caixaCampos.addEventListener("input", (e) => {
    const c = emEdicao && emEdicao.campos.find((x) => x.nome === e.target.name);
    if (c && c.mascara) e.target.value = MASCARAS[c.mascara](e.target.value);
    const caixa = e.target.closest(".gs-oc-campo");
    if (caixa) {
      caixa.classList.remove("gs-oc-invalido");
      const msg = $(".gs-oc-erro", caixa);
      if (msg) msg.hidden = true;
    }
  });
  caixaCampos.addEventListener("change", ajustarVisiveis);

  function marcarErro(nome, texto) {
    const caixa = $(`[data-campo="${nome}"]`, caixaCampos);
    if (!caixa) return;
    caixa.classList.add("gs-oc-invalido");
    const msg = $(".gs-oc-erro", caixa);
    if (msg) {
      msg.textContent = texto;
      msg.hidden = false;
    }
  }

  // mensagens do banco em português claro
  function mensagemDe(erro) {
    const texto = (erro && (erro.message || erro.details)) || String(erro || "");
    if (erro && erro.code === "23505") {
      if (/cnpj/i.test(texto)) return "Já existe um cliente com esse CNPJ.";
      if (/placa/i.test(texto)) return "Já existe um veículo com essa placa.";
      if (/cpf/i.test(texto)) return "Já existe um motorista com esse CPF.";
      return "Já existe um cadastro com esses dados.";
    }
    if (erro && (erro.code === "42501" || /row-level security/i.test(texto))) return "Sem permissão: só o administrador pode salvar isso.";
    return DB.mensagem ? DB.mensagem(erro) : texto || "Sem conexão com o servidor.";
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!emEdicao) return;
    const v = valores();
    let primeiroErro = null;
    emEdicao.campos.forEach((c) => {
      const caixa = $(`[data-campo="${c.nome}"]`, caixaCampos);
      if (caixa && caixa.hidden) return;
      const obrig = c.obrigatorio || (c.obrigatorioSe && c.obrigatorioSe(v));
      let msg = "";
      if (obrig && c.tipo !== "checkbox" && !v[c.nome]) msg = "Campo obrigatório.";
      else if (c.tipo === "email" && v[c.nome] && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v[c.nome])) msg = "E-mail inválido.";
      else if (c.tipo === "password" && v[c.nome] && v[c.nome].length < 8) msg = "Mínimo de 8 caracteres.";
      else if (c.validar && v[c.nome]) {
        const r = c.validar(c.tipo === "number" ? Number(v[c.nome]) : v[c.nome]);
        if (r !== true) msg = r;
      }
      if (msg) {
        marcarErro(c.nome, msg);
        primeiroErro = primeiroErro || c.nome;
      }
    });
    const extras = emEdicao.validarTudo && emEdicao.validarTudo(v);
    if (extras)
      Object.entries(extras).forEach(([nome, msg]) => {
        marcarErro(nome, msg);
        primeiroErro = primeiroErro || nome;
      });
    if (primeiroErro) {
      const el = form.elements[primeiroErro];
      if (el) el.focus();
      return;
    }

    const botao = $("#ad-salvar");
    botao.disabled = true;
    botao.textContent = "Salvando…";
    erroGeral.hidden = true;
    try {
      await emEdicao.salvar(v, emEdicao.item);
      const novo = !emEdicao.item;
      fecharJanela();
      avisar(novo ? "Cadastro criado" : "Cadastro atualizado", "Salvo no banco. Já vale para o portal e a Torre de Controle.");
      await carregarTudo();
    } catch (falha) {
      erroGeral.hidden = false;
      erroGeral.textContent = mensagemDe(falha);
    } finally {
      botao.disabled = false;
      botao.textContent = "Salvar";
    }
  });

  janela.addEventListener("click", (e) => {
    if (e.target === janela || e.target.closest("[data-ad-fechar]")) fecharJanela();
  });

  // botões da tabela e "Novo"
  $("#ad-linhas").addEventListener("click", (e) => {
    const editar = e.target.closest("[data-ad-editar]");
    const senha = e.target.closest("[data-ad-senha]");
    const api = e.target.closest("[data-ad-api]");
    if (api && window.VelozAdminApi) return window.VelozAdminApi.abrir(estado.dados.clientes.find((c) => c.id === api.dataset.adApi));
    const achar = (id) => estado.dados[estado.aba].find((x) => String(x.id) === id);
    if (editar) abrirFormulario(estado.aba, achar(editar.dataset.adEditar));
    else if (senha) abrirSenha(achar(senha.dataset.adSenha));
  });
  $("#ad-novo").addEventListener("click", () => abrirFormulario(estado.aba, null));

  carregarTudo();
})();
