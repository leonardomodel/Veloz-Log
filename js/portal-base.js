/* VelozLog — base comum das telas do Portal B2B (portal.html, portal-manifestos.html…)
   Menu lateral e topo vêm de /partials (portal-lateral, portal-topo) pelo layout.js.
   Aqui ficam os comportamentos dessas partes, todos por "delegação" no document:
   funcionam mesmo que o menu chegue um instante depois do resto da página.
   • menu da conta (Ir para o site / Sair) · aviso rápido (toast) · módulos "em breve"
   Uso nas telas:  window.VelozPortal.avisar("Título", "Texto") */
(() => {
  "use strict";

  const esc = (t) =>
    String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /* ---------- aviso rápido (toast) ---------- */
  const toast = document.createElement("div");
  toast.className = "pt-toast";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.hidden = true;
  document.body.appendChild(toast);
  let timerToast = null;

  function avisar(titulo, texto) {
    toast.innerHTML = `<strong>${esc(titulo)}</strong>${esc(texto)}`;
    toast.hidden = false;
    toast.style.animation = "none";
    void toast.offsetWidth; // reinicia a animação de entrada
    toast.style.animation = "";
    clearTimeout(timerToast);
    timerToast = setTimeout(() => (toast.hidden = true), 3800);
  }

  /* ---------- menu da conta ---------- */
  function abrirMenuConta(abrir) {
    const botao = document.getElementById("pt-conta-botao");
    const menu = document.getElementById("pt-conta-menu");
    if (!botao || !menu) return;
    menu.hidden = !abrir;
    botao.setAttribute("aria-expanded", String(abrir));
  }

  document.addEventListener("click", (e) => {
    const menu = document.getElementById("pt-conta-menu");

    // abre/fecha pelo botão da conta
    if (e.target.closest("#pt-conta-botao")) {
      abrirMenuConta(menu && menu.hidden);
      return;
    }
    // clique fora fecha
    if (menu && !menu.hidden && !menu.contains(e.target)) abrirMenuConta(false);

    // sair do portal
    if (e.target.closest("#pt-sair")) {
      const limpar = () => {
        try {
          sessionStorage.removeItem("velozlog:sessao");
          sessionStorage.removeItem("velozlog:banco"); // cópia dos dados do portal
          // sessão do Supabase (sb-…-auth-token) que tenha sobrado no navegador
          Object.keys(sessionStorage)
            .filter((k) => /^sb-.*-auth-token/.test(k))
            .forEach((k) => sessionStorage.removeItem(k));
        } catch {
          /* ignora */
        }
        location.href = "/login.html";
      };
      // encerra a sessão TAMBÉM no servidor (o token deixa de valer na hora), com limite de espera
      const DBs = window.VelozDB;
      if (DBs && DBs.configurado && DBs.sair)
        Promise.race([DBs.sair().catch(() => {}), new Promise((ok) => setTimeout(ok, 2500))]).then(limpar);
      else limpar();
      return;
    }

    // módulos ainda em implantação
    const emBreve = e.target.closest("[data-em-breve]");
    if (emBreve) {
      e.preventDefault();
      avisar(
        emBreve.dataset.emBreve,
        "Módulo em implantação. Por enquanto, fale com a Torre Dedicada ABC pelo WhatsApp ou Ramal 9099.",
      );
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") abrirMenuConta(false);
  });

  /* =========================================================
     CENTRAL DE NOTIFICAÇÕES (sino do topo, em todas as telas do portal)
     Os avisos são montados a partir dos dados do portal (/js/manifestos.js):
     ocorrências tratadas, saídas para entrega, ocorrências da operação, entregas com
     comprovante, coleta a caminho, fatura a vencer e alerta da telemetria.
     "Lida" fica guardado neste navegador. Clicar leva à tela certa.
     ========================================================= */
  const CHAVE_LIDAS = "velozlog:notificacoes-lidas";
  const lerLidas = () => {
    try {
      return new Set(JSON.parse(localStorage.getItem(CHAVE_LIDAS) || "[]"));
    } catch {
      return new Set();
    }
  };
  const gravarLidas = (lidas) => {
    try {
      localStorage.setItem(CHAVE_LIDAS, JSON.stringify([...lidas].slice(-300)));
    } catch {
      /* sem armazenamento: só não lembra */
    }
  };

  const ICONES_NOT = {
    alerta: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h0" />',
    entrega: '<path d="M2 6h12v10H2z" /><path d="M14 9h4l3 3.5V16h-7" /><circle cx="6" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" />',
    ok: '<circle cx="12" cy="12" r="9" /><path d="M8.5 12l2.5 2.5 4.5-5" />',
    coleta: '<rect x="3" y="3" width="18" height="18" rx="2" /><path d="M12 8v8M8 12h8" />',
    fatura: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" />',
    gps: '<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" />',
    andamento: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" />',
  };

  // "agora" · "há 12 min" · "há 3 h" · "ontem 16:40" · "24/11 14:28"
  function quando(ms) {
    const min = Math.round((Date.now() - ms) / 60000);
    if (min < 1) return "agora";
    if (min < 60) return `há ${min} min`;
    if (min < 6 * 60) return `há ${Math.round(min / 60)} h`;
    const d = new Date(ms);
    const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const dias = Math.round((hoje - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
    if (dias === 0) return `hoje ${hm}`;
    if (dias === 1) return `ontem ${hm}`;
    return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${hm}`;
  }

  function montarNotificacoes() {
    const D = window.VelozManifestos;
    if (!D) return [];
    const agora = Date.now();
    const hojeAs = (h, m) => {
      const d = new Date();
      d.setHours(h, m, 0, 0);
      return Math.min(d.getTime(), agora - 5 * 60000); // nunca no futuro
    };
    const lista = [];

    // 1) ocorrências registradas pelo cliente: a última atualização de cada uma
    (D.ocorrenciasCliente ? D.ocorrenciasCliente() : []).forEach((o) => {
      const ult = o.historico[o.historico.length - 1];
      const fase = D.ESTADOS_OC[o.estado].fase;
      lista.push({
        id: `oc:${o.protocolo}:${o.estado}`,
        tipo: fase === "aberta" ? "alerta" : fase === "encerrada" ? "ok" : "andamento",
        titulo: ult ? `Ocorrência ${o.protocolo} atualizada` : `Ocorrência ${o.protocolo} registrada`,
        texto: `${o.codigo} • ${o.status}${ult && ult.obs ? ` — ${ult.obs}` : ` — ${o.tipo}`}`,
        ts: ult ? ult.ts : o.criada,
        href: `/portal-manifestos.html?busca=${encodeURIComponent(o.protocolo)}`,
      });
    });

    // 2) cargas da operação (situação atual, com ocorrências tratadas aplicadas)
    const cargas = D.todos.map(D.efetivo);
    cargas
      .filter((m) => m.status === "entrega")
      .forEach((m, i) =>
        lista.push({
          id: `entrega:${m.cte}`,
          tipo: "entrega",
          titulo: `${D.codigo(m)} saiu para entrega`,
          texto: `${m.cidade}/${m.uf} • previsão ${String(m.eta).toLowerCase()}`,
          ts: hojeAs(7, 30) - i * 9 * 60000,
          href: `/rastreio.html?codigo=${encodeURIComponent(D.codigo(m))}&de=portal`,
        }),
      );
    cargas
      .filter((m) => m.status === "ocorrencia")
      .forEach((m, i) =>
        lista.push({
          id: `ocorrencia-op:${m.cte}`,
          tipo: "alerta",
          titulo: `Ocorrência na entrega: ${D.codigo(m)}`,
          texto: `${m.rotulo} • ${m.prev}`,
          ts: hojeAs(9, 10) - i * 47 * 60000,
          href: `/rastreio.html?codigo=${encodeURIComponent(D.codigo(m))}&de=portal`,
        }),
      );
    // entregas com comprovante dos últimos 3 dias
    cargas
      .filter((m) => m.status === "entregue" && m.pod)
      .forEach((m) => {
        const p = /(\d{2})\/(\d{2})\/(\d{4}) às (\d{2}):(\d{2})/.exec(m.pod.carimbo);
        if (!p) return;
        const ts = new Date(+p[3], +p[2] - 1, +p[1], +p[4], +p[5]).getTime();
        if (agora - ts > 3 * 86400000) return;
        lista.push({
          id: `pod:${m.cte}:${ts}`,
          tipo: "ok",
          titulo: `${D.codigo(m)} entregue`,
          texto: `Recebido por ${m.pod.recebedor} • comprovante (POD) disponível`,
          ts,
          href: `/portal-manifestos.html?pod=${encodeURIComponent(D.codigo(m))}`,
        });
      });

    // 3) coletas a caminho
    (D.coletas ? D.coletas() : [])
      .filter((c) => c.status === "caminho")
      .forEach((c) =>
        lista.push({
          id: `coleta:${c.protocolo}:caminho`,
          tipo: "coleta",
          titulo: `Coleta ${c.protocolo}: motorista a caminho`,
          texto: `${c.veiculo} • ${c.origem}`,
          ts: Math.min(c.criada + 50 * 60000, agora - 2 * 60000),
          href: `/rastreio.html?codigo=${encodeURIComponent(c.protocolo)}&de=portal`,
        }),
      );

    // 4) fatura em aberto (a mesma da tela de Faturas) e alerta da telemetria
    const ano = new Date().getFullYear();
    lista.push({
      id: `fatura:${ano}-1102`,
      tipo: "fatura",
      titulo: `Fatura #FAT-${ano}-1102 a vencer`,
      texto: `R$ 42.850,00 • vencimento 28/11 via DDA`,
      ts: hojeAs(6, 0),
      href: "/portal-faturas.html",
    });
    const alerta = (D.frota || []).find((v) => v.alerta);
    if (alerta)
      lista.push({
        id: `gps:${alerta.placa}`,
        tipo: "gps",
        titulo: `Alerta de rota: ${alerta.placa}`,
        texto: "BR-116 • tráfego lento na altura de Registro (SP)",
        ts: agora - 12 * 60000,
        href: "/portal-telemetria.html",
      });

    return lista.sort((a, b) => b.ts - a.ts).slice(0, 15);
  }

  let painelNot = null;
  let soNaoLidas = false;

  function criarPainel(botao) {
    const caixa = document.createElement("div");
    caixa.className = "pt-not";
    caixa.id = "pt-notificacoes";
    caixa.setAttribute("role", "dialog");
    caixa.setAttribute("aria-label", "Central de notificações");
    caixa.hidden = true;
    caixa.innerHTML = `
      <header class="pt-not-topo">
        <strong>Notificações <span class="pt-not-qtd" data-not-qtd></span></strong>
        <button type="button" class="pt-not-link" data-not-todas>Marcar todas como lidas</button>
      </header>
      <div class="pt-not-filtros" role="group" aria-label="Filtrar notificações">
        <button type="button" data-not-filtro="todas" aria-pressed="true">Todas</button>
        <button type="button" data-not-filtro="naolidas" aria-pressed="false">Não lidas</button>
      </div>
      <ul class="pt-not-lista" data-not-lista></ul>`;
    // fica ao lado do sino (o topo é posicionado; ver portal.css)
    botao.parentElement.appendChild(caixa);
    return caixa;
  }

  function desenharNotificacoes() {
    const botao = document.getElementById("pt-sino");
    if (!botao) return;
    const lidas = lerLidas();
    const todas = montarNotificacoes();
    const naoLidas = todas.filter((n) => !lidas.has(n.id));

    // número no sino
    const marca = botao.querySelector("i");
    if (marca) {
      marca.textContent = naoLidas.length > 9 ? "9+" : naoLidas.length || "";
      marca.hidden = naoLidas.length === 0;
    }
    botao.setAttribute(
      "aria-label",
      naoLidas.length ? `Notificações (${naoLidas.length} não lidas)` : "Notificações",
    );
    if (!painelNot) return;

    painelNot.querySelector("[data-not-qtd]").textContent = naoLidas.length ? `${naoLidas.length} não lidas` : "";
    const mostrar = soNaoLidas ? naoLidas : todas;
    painelNot.querySelector("[data-not-lista]").innerHTML = mostrar.length
      ? mostrar
          .map(
            (n) => `<li>
              <a class="pt-not-item pt-not-${n.tipo}${lidas.has(n.id) ? "" : " pt-not-nova"}" href="${esc(n.href)}" data-not-id="${esc(n.id)}">
                <span class="pt-not-icone"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES_NOT[n.tipo]}</svg></span>
                <span class="pt-not-texto">
                  <strong>${esc(n.titulo)}</strong>
                  <small>${esc(n.texto)}</small>
                  <em>${esc(quando(n.ts))}</em>
                </span>
              </a>
            </li>`,
          )
          .join("")
      : `<li class="pt-not-vazio">${soNaoLidas ? "Tudo em dia: nenhuma notificação não lida." : "Nenhuma notificação por enquanto."}</li>`;
    painelNot.querySelectorAll("[data-not-filtro]").forEach((b) =>
      b.setAttribute("aria-pressed", String((b.dataset.notFiltro === "naolidas") === soNaoLidas)),
    );
  }

  function abrirNotificacoes(abrir) {
    const botao = document.getElementById("pt-sino");
    if (!botao) return;
    // o topo pode ter sido trocado (versão nova do partial): recria o painel junto dele
    if (painelNot && !painelNot.isConnected) painelNot = null;
    if (!painelNot) painelNot = criarPainel(botao);
    painelNot.hidden = !abrir;
    botao.setAttribute("aria-expanded", String(abrir));
    if (abrir) desenharNotificacoes();
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("#pt-sino")) {
      abrirNotificacoes(!painelNot || painelNot.hidden);
      return;
    }
    if (!painelNot || painelNot.hidden) return;

    const item = e.target.closest("[data-not-id]");
    if (item) {
      const lidas = lerLidas();
      lidas.add(item.dataset.notId);
      gravarLidas(lidas); // e segue o link
      return;
    }
    if (e.target.closest("[data-not-todas]")) {
      const lidas = lerLidas();
      montarNotificacoes().forEach((n) => lidas.add(n.id));
      gravarLidas(lidas);
      desenharNotificacoes();
      return;
    }
    const filtro = e.target.closest("[data-not-filtro]");
    if (filtro) {
      soNaoLidas = filtro.dataset.notFiltro === "naolidas";
      desenharNotificacoes();
      return;
    }
    // clique fora fecha
    if (!painelNot.contains(e.target)) abrirNotificacoes(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && painelNot && !painelNot.hidden) {
      abrirNotificacoes(false);
      const botao = document.getElementById("pt-sino");
      if (botao) botao.focus();
    }
  });

  // número no sino assim que o topo carregar, e sempre que uma ocorrência mudar
  document.addEventListener("layout:pronto", desenharNotificacoes);
  document.addEventListener("vl:ocorrencias", desenharNotificacoes);
  if (document.getElementById("pt-sino")) setTimeout(desenharNotificacoes, 0);

  /* ---------- usuário logado pelo banco (Supabase): nome, papel e empresa ---------- */
  const PAPEIS = { cliente: "Cliente B2B", admin: "Administrador", equipe: "Equipe VelozLog", atendente: "Atendente VelozLog", operador: "Operador" };
  function mostrarConta() {
    const conta = window.VelozManifestos && window.VelozManifestos.conta;
    if (!conta || !conta.perfil) return; // demonstração: mantém os dados de exemplo
    const { perfil, empresa } = conta;
    // menu "Administração": só para o admin
    document.querySelectorAll("[data-so-admin]").forEach((el) => (el.hidden = perfil.papel !== "admin"));
    const nomeEmpresa = empresa ? empresa.nome_fantasia || empresa.razao_social : "Conta VelozLog";
    const papel = PAPEIS[perfil.papel] || (perfil.papel ? perfil.papel[0].toUpperCase() + perfil.papel.slice(1) : "");
    const texto = (sel, valor) => {
      const el = document.querySelector(sel);
      if (el && valor) el.textContent = valor;
    };
    // topo (todas as telas)
    texto(".pt-conta-texto strong", nomeEmpresa);
    texto(".pt-conta-texto small", perfil.nome);
    // cartão da Visão Geral
    texto(".pt-perfil-nome h1", perfil.nome);
    texto(".pt-perfil-nome .pt-tag-laranja", papel);
    texto(".pt-perfil-linha > span:first-child", empresa ? empresa.razao_social : nomeEmpresa);
    // CNPJ guardado só com números no banco: mostra formatado (11.222.333/0001-81)
    const cnpjFmt = (c) => {
      const d = String(c || "").replace(/\D/g, "");
      return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : c;
    };
    texto(".pt-perfil-linha .pt-mono", empresa && empresa.cnpj ? `CNPJ: ${cnpjFmt(empresa.cnpj)}` : "");
    // contrato do cliente (Administração → Clientes): SLA e tabela de frete; sem cadastro, some
    const sla = document.querySelector(".pt-perfil-nome .pt-tag-lavanda");
    if (sla) {
      sla.hidden = !(empresa && empresa.sla_contratado);
      if (!sla.hidden) sla.innerHTML = `<i></i> SLA Contratado: ${esc(String(empresa.sla_contratado).replace(".", ","))}%`;
    }
    const tabela = document.querySelector(".pt-perfil-tabela");
    if (tabela) {
      tabela.hidden = !(empresa && empresa.tabela_frete);
      if (!tabela.hidden) tabela.textContent = `Tabela Negociada: ${empresa.tabela_frete}`;
    }
  }
  document.addEventListener("layout:pronto", mostrarConta); // o topo chega pelo partial
  setTimeout(mostrarConta, 0);

  /* ---------- ALTERAR MINHA SENHA (todas as telas do portal) ----------
     Confere a senha atual antes (uma sessão esquecida aberta não troca a senha de ninguém).
     Regras: 8+ caracteres, com letra maiúscula, minúscula e número. */
  function janelaSenha() {
    let j = document.getElementById("pt-senha-janela");
    if (j) return j;
    j = document.createElement("dialog");
    j.id = "pt-senha-janela";
    j.className = "pt-senha-janela";
    j.setAttribute("aria-labelledby", "pt-senha-titulo");
    j.innerHTML = `
      <form method="dialog" class="pt-senha-form" novalidate>
        <h2 id="pt-senha-titulo">Alterar minha senha</h2>
        <p>Use pelo menos 8 caracteres, com letra maiúscula, minúscula e número.</p>
        <label>Senha atual<input type="password" name="atual" autocomplete="current-password" required></label>
        <label>Nova senha<input type="password" name="nova" autocomplete="new-password" required></label>
        <label>Repita a nova senha<input type="password" name="repita" autocomplete="new-password" required></label>
        <p class="pt-senha-erro" role="alert" hidden></p>
        <div class="pt-senha-botoes">
          <button type="button" class="pt-senha-cancelar" data-senha-fechar>Cancelar</button>
          <button type="submit" class="pt-senha-salvar">Salvar nova senha</button>
        </div>
      </form>`;
    document.body.appendChild(j);
    const form = j.querySelector("form");
    const erro = j.querySelector(".pt-senha-erro");
    const mostrarErro = (t) => {
      erro.textContent = t;
      erro.hidden = !t;
    };
    j.addEventListener("click", (e) => {
      if (e.target === j || e.target.closest("[data-senha-fechar]")) j.close();
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const { atual, nova, repita } = form.elements;
      if (!atual.value) return mostrarErro("Informe a senha atual.");
      if (nova.value.length < 8 || !/[a-z]/.test(nova.value) || !/[A-Z]/.test(nova.value) || !/\d/.test(nova.value))
        return mostrarErro("A nova senha precisa de 8+ caracteres, com maiúscula, minúscula e número.");
      if (nova.value !== repita.value) return mostrarErro("A repetição não confere com a nova senha.");
      if (nova.value === atual.value) return mostrarErro("A nova senha precisa ser diferente da atual.");
      const DB = window.VelozDB;
      if (!DB || !DB.configurado || !DB.alterarSenha) return mostrarErro("Sem conexão com o servidor. Tente de novo em instantes.");
      const botao = form.querySelector(".pt-senha-salvar");
      botao.disabled = true;
      mostrarErro("");
      try {
        await DB.alterarSenha(atual.value, nova.value);
        form.reset();
        j.close();
        avisar("Senha alterada", "Use a nova senha no próximo acesso.");
      } catch (falha) {
        mostrarErro(falha && falha.code === "senha_atual" ? "A senha atual não confere." : DB.mensagem(falha));
      } finally {
        botao.disabled = false;
      }
    });
    return j;
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#pt-minha-senha")) return;
    abrirMenuConta(false);
    const j = janelaSenha();
    j.querySelector(".pt-senha-erro").hidden = true;
    if (typeof j.showModal === "function") j.showModal();
    else j.setAttribute("open", "");
    j.querySelector('input[name="atual"]').focus();
  });

  /* ---------- SAÍDA POR INATIVIDADE ----------
     30 min sem usar o portal (em qualquer aba) → sai sozinho. Protege computador de expedição
     compartilhado. O último uso fica na sessão do navegador (vale entre as telas do portal). */
  const LIMITE_INATIVO = 30 * 60 * 1000;
  const CHAVE_USO = "velozlog:ultimo-uso";
  const marcarUso = () => {
    try {
      sessionStorage.setItem(CHAVE_USO, String(Date.now()));
    } catch {
      /* ignora */
    }
  };
  const ultimoUso = () => {
    try {
      return Number(sessionStorage.getItem(CHAVE_USO)) || Date.now();
    } catch {
      return Date.now();
    }
  };
  if (document.body.classList.contains("pt-corpo")) {
    if (Date.now() - ultimoUso() > LIMITE_INATIVO) setTimeout(() => sairPorInatividade(), 0);
    else marcarUso();
    let marcado = 0;
    ["click", "keydown", "scroll", "pointermove"].forEach((ev) =>
      document.addEventListener(
        ev,
        () => {
          if (Date.now() - marcado > 30000) {
            marcado = Date.now();
            marcarUso();
          }
        },
        { passive: true },
      ),
    );
    setInterval(() => {
      if (Date.now() - ultimoUso() > LIMITE_INATIVO) sairPorInatividade();
    }, 60000);
  }
  function sairPorInatividade() {
    try {
      sessionStorage.setItem("velozlog:motivo-saida", "inatividade");
    } catch {
      /* ignora */
    }
    const botao = document.getElementById("pt-sair");
    if (botao) botao.click();
    else location.href = "/login.html";
  }

  window.VelozPortal = { avisar, esc };
})();
