/* VelozLog — Ocorrências registradas pelo cliente (portal-manifestos.html)
   • "Registrar Ocorrência" (botão do cartão abaixo da tabela ou link do aviso no topo) abre a janela;
     (no cartão do topo, a busca por uma coleta também oferece "Registrar ocorrência")
   • tipo, quando foi constatada, volumes afetados, descrição, contato e fotos (até 5)
   • gera o protocolo OCR-ANO-NNNN, guarda neste navegador (/js/manifestos.js) e:
       – lista no cartão "Ocorrências Registradas"
       – marca a linha da carga na tabela (etiqueta com o protocolo)
       – aparece no histórico da página de rastreio da carga
   • abrir direto: portal-manifestos.html?ocorrencia=VLZ-0089241-SP
   DEMONSTRAÇÃO: sem servidor. As fotos não são enviadas (guardamos só a quantidade). */
(() => {
  "use strict";

  const dados = window.VelozManifestos;
  const janela = document.getElementById("gs-oc-janela");
  if (!dados || !janela) return;

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) =>
    String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const avisar = (t, x) => window.VelozPortal && window.VelozPortal.avisar(t, x);
  const ANO = new Date().getFullYear();
  const MAX_FOTOS = 5;

  const form = $("#gs-oc-form");
  const campos = {
    carga: $("#gs-oc-carga"),
    tipo: $("#gs-oc-tipo"),
    quando: $("#gs-oc-quando"),
    volumes: $("#gs-oc-volumes"),
    contato: $("#gs-oc-contato"),
    descricao: $("#gs-oc-descricao"),
  };
  // logado pelo banco: o contato de retorno já vem com o nome do usuário (e o telefone da empresa)
  if (dados.conta && dados.conta.perfil && campos.contato) {
    const tel = dados.conta.empresa && dados.conta.empresa.telefone;
    // defaultValue: o form.reset() ao abrir a janela volta para este valor (e não para o do HTML)
    campos.contato.defaultValue = campos.contato.value = [dados.conta.perfil.nome, tel].filter(Boolean).join(" • ");
  }
  const arquivos = $("#gs-oc-arquivos");
  const miniaturas = $("#gs-oc-miniaturas");
  let fotos = []; // { nome, url }

  // carga pelo que foi digitado: código de envio (VLZ-…), CT-e ou protocolo de coleta (COL-…).
  // Volta a SITUAÇÃO ATUAL (com ocorrência tratada aplicada) ou null.
  const cargaDe = (texto) => (String(texto || "").trim() ? dados.buscar(texto) : null);
  /* ---------- FASE DA CARGA × TIPO DE OCORRÊNCIA ----------
     Cada tipo só vale nas fases em que faz sentido (ex.: "Destinatário ausente" só quando a
     carga saiu para entrega). A MESMA tabela está no banco (supabase/09-ocorrencias-por-fase.sql),
     que confere de novo ao registrar.
       antes_coleta · no_cd · transito · entrega · entregue (até 7 dias) — pedido VLZ
       col_antes · col_depois — devolução COL (antes / depois de coletar no destinatário) */
  const DIAS_APOS_ENTREGA = 7;
  const TIPOS_FASES = {
    "Destinatário ausente": ["entrega"],
    "Estabelecimento fechado": ["entrega"],
    "Recusa pelo destinatário": ["entrega"],
    "Atraso na entrega": ["no_cd", "transito", "entrega"],
    "Entrega em local diferente do combinado": ["entrega", "entregue"],
    "Endereço errado ou incompleto": ["antes_coleta", "no_cd", "transito", "entrega"],
    "Número do endereço errado": ["antes_coleta", "no_cd", "transito", "entrega"],
    "Destinatário não localizado / mudou-se": ["transito", "entrega"],
    "Telefone de contato errado": ["antes_coleta", "no_cd", "transito", "entrega"],
    "Avaria na mercadoria": ["no_cd", "transito", "entrega", "entregue"],
    "Embalagem violada": ["no_cd", "transito", "entrega", "entregue"],
    "Falta de volumes": ["no_cd", "transito", "entrega", "entregue"],
    "Quantidade de volumes divergente": ["no_cd", "transito", "entrega", "entregue"],
    "Volume trocado (mercadoria de outro cliente)": ["entrega", "entregue"],
    "Extravio / carga não recebida": ["no_cd", "transito", "entrega"],
    "Divergência na NF-e": ["antes_coleta", "no_cd", "transito"],
    "NF-e ausente ou cancelada": ["antes_coleta", "no_cd"],
    "Canhoto não devolvido / POD pendente": ["entregue"],
    "Coleta não realizada": ["antes_coleta", "col_antes"],
    "Coleta com atraso": ["antes_coleta", "col_antes"],
    "Veículo inadequado para a carga": ["antes_coleta", "col_antes"],
    "Devolução não coletada": ["col_antes"],
    "Devolução com avaria": ["col_depois"],
    "Devolução com volumes faltando": ["col_depois"],
    "Devolução sem NF-e de retorno": ["col_antes", "col_depois"],
    "Devolução recusada no recebimento": ["col_depois"],
    "Atraso no retorno da devolução": ["col_depois"],
    Outro: ["antes_coleta", "no_cd", "transito", "entrega", "entregue", "col_antes", "col_depois"],
  };
  const NOME_FASE = {
    antes_coleta: "aguardando coleta",
    no_cd: "no centro de distribuição",
    transito: "em trânsito",
    entrega: "saiu para entrega",
    entregue: "entregue (até 7 dias)",
    col_antes: "devolução aguardando coleta",
    col_depois: "devolução a caminho do CD",
  };
  // fase da carga (situação atual, com ocorrências já tratadas aplicadas). null = não aceita mais
  function faseDa(m) {
    if (!m) return null;
    const devolucao = m.ehColeta && (m.tipoAndamento === "devolucao" || /^COL/.test(m.codigoRastreio || ""));
    if (devolucao) {
      if (m.status === "entregue") return null; // recebida no CD: concluída
      return m.situacaoPropria && m.situacaoPropria.etapa >= 1 ? "col_depois" : "col_antes";
    }
    if (m.ehColeta) return "antes_coleta"; // coleta para envio antiga (ainda não virou pedido)
    switch (m.status) {
      case "coleta":
        return "antes_coleta";
      case "hub":
        return "no_cd";
      case "transito":
        return "transito";
      case "entrega":
      case "ocorrencia":
        return "entrega";
      case "entregue": {
        // reclamação pós-entrega (avaria, falta, canhoto…) só até 7 dias depois
        const quando = m.entregueEm ? Date.parse(m.entregueEm) : null;
        return !quando || Date.now() - quando <= DIAS_APOS_ENTREGA * 86400000 ? "entregue" : null;
      }
      default:
        return "transito";
    }
  }
  const tiposDaFase = (fase) => Object.keys(TIPOS_FASES).filter((t) => TIPOS_FASES[t].includes(fase));
  // finalizada = não aceita nenhuma ocorrência (devolução concluída ou entregue há mais de 7 dias)
  const finalizada = (m) => !!m && !faseDa(m);
  // volumes da carga (a coleta guarda "6 Paletes")
  const volumesDe = (m) => (m ? Number(m.vols) || parseInt(m.vol, 10) || 0 : 0);

  // cor do status da ocorrência: aberta (vermelho) · andamento (âmbar) · resolvida (verde) · cancelada (azul)
  const CLASSE_FASE = {
    aberta: "gs-status-ocorrencia",
    andamento: "gs-status-transito",
    encerrada: "gs-status-entregue",
    cancelada: "gs-status-coleta",
  };

  /* ---------- sugestões do campo "Carga": envios e coletas ainda em andamento ---------- */
  function montarSugestoes() {
    const envios = dados.todos
      .map(dados.efetivo)
      .filter((m) => !finalizada(m))
      .map((m) => `<option value="${esc(dados.codigo(m))}">CT-e ${esc(m.cte)} • ${esc(m.cidade)}/${esc(m.uf)} • ${esc(m.rotulo)}</option>`);
    const coletas = (dados.coletas ? dados.coletas() : [])
      .map((c) => dados.buscarColeta(c.protocolo))
      .filter((m) => m && !finalizada(m))
      .map((m) => `<option value="${esc(m.codigoRastreio)}">Coleta • ${esc(m.origemInfo.nome)} • ${esc(m.tag)}</option>`);
    $("#gs-oc-cargas").innerHTML = [...coletas, ...envios].join("");
  }
  montarSugestoes();
  document.addEventListener("vl:ocorrencias", montarSugestoes);

  /* ---------- data e hora padrão: agora (sem permitir o futuro) ---------- */
  const doisDig = (n) => String(n).padStart(2, "0");
  const paraCampo = (d) =>
    `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}T${doisDig(d.getHours())}:${doisDig(d.getMinutes())}`;

  /* ---------- validação ---------- */
  const REGRAS = {
    carga: () => {
      const m = cargaDe(campos.carga.value);
      return !!m && !finalizada(m);
    },
    tipo: () => {
      if (!campos.tipo.value) return false;
      const fase = faseDa(cargaDe(campos.carga.value));
      return !fase || (TIPOS_FASES[campos.tipo.value] || []).includes(fase);
    },
    quando: () => {
      const d = new Date(campos.quando.value);
      return !isNaN(d) && d.getTime() <= Date.now() + 60000;
    },
    volumes: () => {
      if (!campos.volumes.value) return true; // opcional
      const v = Number(campos.volumes.value);
      const total = volumesDe(cargaDe(campos.carga.value));
      return Number.isInteger(v) && v >= 1 && (!total || v <= total);
    },
    contato: () => campos.contato.value.trim().length >= 8,
    descricao: () => campos.descricao.value.trim().length >= 10,
  };

  function mostrarErro(nome, mostrar) {
    const caixa = campos[nome].closest(".gs-oc-campo");
    // carga: diz o motivo (vazio, não encontrada ou já finalizada)
    if (nome === "carga" && mostrar) {
      const texto = campos.carga.value.trim();
      const m = cargaDe(texto);
      $("#gs-oc-carga-erro").textContent = !texto
        ? "Informe o código da carga."
        : !m
          ? "Código não encontrado. Use o código de envio (VLZ-…), o CT-e ou o protocolo de coleta (COL-…)."
          : "Esta carga já foi finalizada e não aceita mais ocorrência (entregue há mais de 7 dias ou devolução concluída).";
    }
    if (nome === "tipo") {
      const fase = faseDa(cargaDe(campos.carga.value));
      $(".gs-oc-erro", caixa).textContent =
        mostrar && campos.tipo.value && fase
          ? `"${campos.tipo.value}" não se aplica a uma carga ${NOME_FASE[fase]}. Escolha um tipo da lista.`
          : "Escolha o tipo de ocorrência.";
    }
    caixa.classList.toggle("gs-oc-invalido", mostrar);
    $(".gs-oc-erro", caixa).hidden = !mostrar;
    campos[nome].setAttribute("aria-invalid", String(mostrar));
  }

  Object.keys(REGRAS).forEach((nome) =>
    ["input", "change"].forEach((ev) =>
      campos[nome].addEventListener(ev, () => {
        if (campos[nome].getAttribute("aria-invalid") === "true" && REGRAS[nome]()) mostrarErro(nome, false);
      }),
    ),
  );

  // tipos de ocorrência: só os que fazem sentido na fase da carga escolhida
  const dicaTipo = document.createElement("small");
  dicaTipo.className = "gs-oc-dica-tipo";
  campos.tipo.insertAdjacentElement("afterend", dicaTipo);
  function filtrarTipos() {
    const fase = faseDa(cargaDe(campos.carga.value));
    const validos = fase ? tiposDaFase(fase) : null;
    [...campos.tipo.options].forEach((o) => {
      if (!o.value) return;
      const ok = !validos || validos.includes(o.value);
      o.hidden = !ok;
      o.disabled = !ok;
    });
    [...campos.tipo.querySelectorAll("optgroup")].forEach((g) => (g.hidden = ![...g.children].some((o) => !o.hidden)));
    if (campos.tipo.value && validos && !validos.includes(campos.tipo.value)) campos.tipo.value = "";
    dicaTipo.textContent = fase ? `Tipos disponíveis para uma carga ${NOME_FASE[fase]}.` : "";
  }
  ["change", "input"].forEach((ev) => campos.carga.addEventListener(ev, filtrarTipos));

  // volumes afetados: no máximo o total da carga escolhida
  campos.carga.addEventListener("change", () => {
    const total = volumesDe(cargaDe(campos.carga.value));
    if (total) {
      campos.volumes.max = total;
      campos.volumes.placeholder = `De 1 a ${total}`;
    } else {
      campos.volumes.removeAttribute("max");
      campos.volumes.placeholder = "Ex.: 2";
    }
  });

  /* ---------- fotos ---------- */
  function mostrarFotos() {
    miniaturas.innerHTML = fotos
      .map(
        (f, i) => `<li>
          <img src="${f.url}" alt="${esc(f.nome)}">
          <button type="button" data-oc-remover="${i}" aria-label="Remover ${esc(f.nome)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>
          </button>
        </li>`,
      )
      .join("");
  }

  arquivos.addEventListener("change", () => {
    const novas = [...arquivos.files].filter((f) => f.type.startsWith("image/"));
    const cabem = MAX_FOTOS - fotos.length;
    novas.slice(0, cabem).forEach((f) => fotos.push({ nome: f.name, url: URL.createObjectURL(f) }));
    if (novas.length > cabem) avisar("Fotos", `Cabem até ${MAX_FOTOS} fotos por ocorrência.`);
    arquivos.value = "";
    mostrarFotos();
  });

  miniaturas.addEventListener("click", (e) => {
    const b = e.target.closest("[data-oc-remover]");
    if (!b) return;
    const [removida] = fotos.splice(Number(b.dataset.ocRemover), 1);
    if (removida) URL.revokeObjectURL(removida.url);
    mostrarFotos();
  });

  /* ---------- abrir e fechar ---------- */
  function limpar() {
    form.reset();
    campos.contato.value = campos.contato.defaultValue;
    fotos.forEach((f) => URL.revokeObjectURL(f.url));
    fotos = [];
    mostrarFotos();
    Object.keys(REGRAS).forEach((nome) => mostrarErro(nome, false));
  }

  function abrir(cte = "") {
    limpar();
    const agora = new Date();
    campos.quando.value = paraCampo(agora);
    campos.quando.max = paraCampo(agora);
    // vindo da linha da carga: já preenche o código de envio
    const m = cargaDe(cte);
    campos.carga.value = m && !finalizada(m) ? dados.codigo(m) : "";
    campos.carga.dispatchEvent(new Event("change"));
    if (typeof janela.showModal === "function") janela.showModal();
    else janela.setAttribute("open", "");
    (campos.carga.value ? campos.tipo : campos.carga).focus();
  }

  const fechar = () => (typeof janela.close === "function" ? janela.close() : janela.removeAttribute("open"));

  document.addEventListener("click", (e) => {
    const naLinha = e.target.closest("[data-ocorrencia]");
    if (naLinha) {
      e.preventDefault();
      abrir(naLinha.dataset.ocorrencia);
    } else if (e.target.closest("[data-oc-nova]")) {
      abrir();
    } else if (e.target.closest("[data-oc-fechar]")) {
      fechar();
    }
  });
  // clique no fundo escuro fecha (a janela não tem espaço vazio próprio: o form ocupa tudo)
  janela.addEventListener("click", (e) => {
    if (e.target === janela) fechar();
  });

  /* ---------- registrar ---------- */
  let registrando = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (registrando) return;
    const invalidos = Object.keys(REGRAS).filter((nome) => !REGRAS[nome]());
    Object.keys(REGRAS).forEach((nome) => mostrarErro(nome, invalidos.includes(nome)));
    if (invalidos.length) {
      campos[invalidos[0]].focus();
      return;
    }

    const m = cargaDe(campos.carga.value);
    const existentes = dados.ocorrenciasCliente();
    // com o banco, o protocolo definitivo vem dele (este é só o provisório da demonstração)
    let protocolo = `OCR-${ANO}-${String(1041 + existentes.length).padStart(4, "0")}`;
    const ocorrencia = {
      protocolo,
      cte: m.cte,
      codigo: dados.codigo(m),
      cidade: m.cidade,
      uf: m.uf,
      tipo: campos.tipo.value,
      quando: new Date(campos.quando.value).toISOString(),
      volumes: campos.volumes.value ? Number(campos.volumes.value) : null,
      descricao: campos.descricao.value.trim(),
      contato: campos.contato.value.trim(),
      fotos: fotos.length,
      status: "Em análise pela Torre",
      criada: Date.now(),
    };

    const botaoEnviar = form.querySelector('[type="submit"]');
    registrando = true;
    if (botaoEnviar) botaoEnviar.disabled = true;
    try {
      const salva = await Promise.resolve(dados.salvarOcorrencia(ocorrencia));
      if (salva && salva.protocolo) protocolo = salva.protocolo;
    } catch (erro) {
      console.warn("[VelozDB] ocorrência não registrada:", erro && (erro.message || erro));
      avisar(
        "Não foi possível registrar",
        dados.modoBanco
          ? `${(window.VelozDB && window.VelozDB.mensagem ? window.VelozDB.mensagem(erro) : "Sem conexão com o servidor agora.")} Os dados continuam no formulário.`
          : "Este navegador bloqueou o armazenamento. Fale com a Torre: 0800 700 8900, ramal 9099.",
      );
      return;
    } finally {
      registrando = false;
      if (botaoEnviar) botaoEnviar.disabled = false;
    }
    fechar();
    mostrarLista(protocolo);
    avisar("Ocorrência registrada", `Protocolo ${protocolo}. A Torre de Controle responde em até 2 horas úteis.`);
  });

  /* ---------- lista "Ocorrências Registradas" ---------- */
  const dataHora = (ms) => {
    const d = new Date(ms);
    return `${d.toLocaleDateString("pt-BR")} • ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  };

  function mostrarLista(destacar = null) {
    const lista = dados.ocorrenciasCliente();
    $("#gs-oc-vazio").hidden = lista.length > 0;
    $("#gs-oc-linhas").innerHTML = lista
      .map((o) => {
        const resumo = o.descricao.length > 90 ? `${o.descricao.slice(0, 90)}…` : o.descricao;
        const extras = [o.volumes ? `${o.volumes} vol.` : "", o.fotos ? `${o.fotos} foto${o.fotos > 1 ? "s" : ""}` : ""]
          .filter(Boolean)
          .join(" • ");
        const fase = dados.ESTADOS_OC[o.estado].fase;
        const ultimo = o.historico.length ? o.historico[o.historico.length - 1] : null;
        // sem botões na linha: clicar mostra a ocorrência no cartão do topo (Tratar, Rastrear, Acompanhar)
        return `<tr class="gs-oc-linha${o.protocolo === destacar ? " gs-oc-nova" : ""}" data-oc-ver="${esc(o.protocolo)}" tabindex="0" title="Ver e tratar ${esc(o.protocolo)}">
          <td><strong class="gs-oc-protocolo">${esc(o.protocolo)}</strong><small>${esc(dataHora(o.criada))}</small></td>
          <td><strong>${esc(o.codigo)}</strong><small>${esc(o.cidade)} / ${esc(o.uf)}</small></td>
          <td><strong>${esc(o.tipo)}</strong>${extras ? `<small>${esc(extras)}</small>` : ""}</td>
          <td class="gs-oc-desc" title="${esc(o.descricao)}">${esc(resumo)}</td>
          <td>
            <span class="gs-status ${CLASSE_FASE[o.estado] || CLASSE_FASE[fase]}">${esc(o.status)}</span>
            ${ultimo ? `<small class="gs-oc-atualizado">Atualizada ${esc(dataHora(ultimo.ts))}</small>` : ""}
          </td>
        </tr>`;
      })
      .join("");
  }

  mostrarLista();

  // clicar (ou Enter) numa ocorrência: põe o protocolo na busca → o cartão do topo
  // mostra a ocorrência com os botões Tratar, Rastrear e Acompanhar (/js/gestao.js)
  function verNoTopo(protocolo) {
    const busca = $("#gs-busca");
    if (!busca) return;
    busca.value = protocolo;
    busca.dispatchEvent(new Event("input", { bubbles: true }));
    const cartao = $("#gs-coleta-resultado");
    if (cartao) {
      const topo = cartao.getBoundingClientRect().top + window.scrollY - 140;
      window.scrollTo({ top: topo, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }
  $("#gs-oc-linhas").addEventListener("click", (e) => {
    const tr = e.target.closest("[data-oc-ver]");
    if (tr) verNoTopo(tr.dataset.ocVer);
  });
  $("#gs-oc-linhas").addEventListener("keydown", (e) => {
    const tr = e.target.closest("[data-oc-ver]");
    if (tr && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      verNoTopo(tr.dataset.ocVer);
    }
  });
  // ocorrência tratada: a lista também atualiza (status e "Atualizada …")
  document.addEventListener("vl:ocorrencias", (e) => mostrarLista(e.detail && e.detail.protocolo));

  /* =========================================================
     TRATAR OCORRÊNCIA
     Mostra o resumo e o andamento; oferece só as próximas etapas possíveis.
     "Pendência solucionada" ou "Colocar para despacho" iniciam o ciclo da nova
     tentativa (em rota → saiu para entrega → entregue). Cada etapa atualiza a
     situação da carga em todo o site (rastreio, card da home, tabela, Visão Geral).
     ========================================================= */
  const janelaTrat = $("#gs-trat-janela");
  const formTrat = $("#gs-trat-form");
  const selAcao = $("#gs-trat-acao");
  const campoObs = $("#gs-trat-obs");
  const campoRecebedor = $("#gs-trat-recebedor");
  const campoDoc = $("#gs-trat-doc");
  let emTratamento = null; // protocolo aberto na janela

  // etapas em que "o que foi feito" é obrigatório
  const PEDE_OBS = ["aguardando", "solucionada", "devolucao", "cancelada", "analise"];
  // etapas que pedem quem recebeu
  const PEDE_RECEBEDOR = ["entregue", "devolvido"];

  const erroTrat = (campo, mostrar) => {
    const caixa = campo.closest(".gs-oc-campo");
    caixa.classList.toggle("gs-oc-invalido", mostrar);
    $(".gs-oc-erro", caixa).hidden = !mostrar;
    campo.setAttribute("aria-invalid", String(mostrar));
  };

  function ajustarCamposTrat() {
    const estado = selAcao.value;
    const pedeRecebedor = PEDE_RECEBEDOR.includes(estado);
    janelaTrat.querySelectorAll("[data-trat-recebedor]").forEach((el) => (el.hidden = !pedeRecebedor));
    $("#gs-trat-obs-opcional").hidden = PEDE_OBS.includes(estado);
    [selAcao, campoObs, campoRecebedor].forEach((c) => erroTrat(c, false));
  }
  selAcao.addEventListener("change", ajustarCamposTrat);

  function abrirTratamento(protocolo) {
    const o = dados.ocorrenciasCliente().find((x) => x.protocolo === protocolo);
    if (!o) return;
    emTratamento = protocolo;
    const estado = dados.ESTADOS_OC[o.estado];
    const encerrada = estado.fase === "encerrada";

    $("#gs-trat-protocolo").textContent = o.protocolo;
    $("#gs-trat-resumo").innerHTML = [
      ["Carga", `${o.codigo} • ${o.cidade}/${o.uf}`],
      ["Tipo", o.tipo],
      ["Registrada em", dataHora(o.criada)],
      ["Situação atual", o.status],
      ["Contato", o.contato],
      ["Volumes / fotos", [o.volumes ? `${o.volumes} vol.` : "—", o.fotos ? `${o.fotos} foto(s)` : "sem fotos"].join(" • ")],
      ["Descrição", o.descricao],
    ]
      .map(([dt, dd]) => `<div${dt === "Descrição" ? ' class="gs-trat-largo"' : ""}><dt>${esc(dt)}</dt><dd>${esc(dd)}</dd></div>`)
      .join("");

    // andamento: do mais recente ao registro
    const passos = [
      ...[...o.historico].reverse().map((h) => ({
        titulo: dados.ESTADOS_OC[h.estado] ? dados.ESTADOS_OC[h.estado].rotulo : h.estado,
        texto: [h.obs, h.recebedor ? `Recebido por ${h.recebedor}${h.doc ? ` (doc. ${h.doc})` : ""}` : ""].filter(Boolean).join(" • "),
        ts: h.ts,
        fase: dados.ESTADOS_OC[h.estado] ? dados.ESTADOS_OC[h.estado].fase : "aberta",
      })),
      { titulo: "Ocorrência registrada", texto: o.tipo, ts: o.criada, fase: "aberta" },
    ];
    $("#gs-trat-linha").innerHTML = passos
      .map(
        (p, i) => `<li class="gs-trat-passo gs-trat-${p.fase}${i === 0 ? " gs-trat-atual" : ""}">
          <span class="gs-trat-ponto" aria-hidden="true"></span>
          <div><strong>${esc(p.titulo)}</strong>${p.texto ? `<p>${esc(p.texto)}</p>` : ""}</div>
          <small>${esc(dataHora(p.ts))}</small>
        </li>`,
      )
      .join("");

    // próximas etapas possíveis. Com o banco: TRATAR é da equipe VelozLog; o cliente só
    // pode CANCELAR uma ocorrência que abriu por engano (o banco confere de novo)
    const soCancelar = dados.modoBanco && !dados.ehEquipe;
    const permitidas = soCancelar ? estado.proximos.filter((e) => e === "cancelada") : estado.proximos;
    const semAcao = !encerrada && !permitidas.length; // cliente: ocorrência já em tratamento pela Torre
    selAcao.innerHTML =
      '<option value="">Selecione…</option>' +
      permitidas.map((e) => `<option value="${e}">${esc(dados.ACOES_OC[e])}</option>`).join("");
    formTrat.reset();
    ajustarCamposTrat();

    janelaTrat.querySelectorAll("[data-trat-form]").forEach((el) => (el.hidden = encerrada || semAcao));
    $("#gs-trat-enviar").hidden = encerrada || semAcao;
    if (soCancelar) $("#gs-trat-enviar").textContent = "Cancelar ocorrência";
    const aviso = $("#gs-trat-encerrada");
    aviso.hidden = !encerrada && !semAcao;
    aviso.textContent = semAcao
      ? "A Torre de Controle VelozLog está tratando esta ocorrência. Você acompanha cada etapa aqui e no rastreio da carga."
      : encerrada
      ? o.estado === "cancelada"
        ? "Ocorrência cancelada. Se o problema continuar, registre uma nova ocorrência."
        : `Ocorrência encerrada: ${o.status.replace("Resolvida • ", "").toLowerCase()}. O rastreio da carga já mostra o resultado.`
      : "";

    if (typeof janelaTrat.showModal === "function") janelaTrat.showModal();
    else janelaTrat.setAttribute("open", "");
    (encerrada || semAcao ? $("[data-trat-fechar]", janelaTrat) : selAcao).focus();
  }

  const fecharTrat = () =>
    typeof janelaTrat.close === "function" ? janelaTrat.close() : janelaTrat.removeAttribute("open");

  document.addEventListener("click", (e) => {
    const tratar = e.target.closest("[data-oc-tratar]");
    if (tratar) abrirTratamento(tratar.dataset.ocTratar);
    else if (e.target.closest("[data-trat-fechar]")) fecharTrat();
  });
  janelaTrat.addEventListener("click", (e) => {
    if (e.target === janelaTrat) fecharTrat();
  });

  formTrat.addEventListener("submit", async (e) => {
    e.preventDefault();
    const estado = selAcao.value;
    const obs = campoObs.value.trim();
    const recebedor = campoRecebedor.value.trim();
    const faltaAcao = !estado;
    const faltaObs = !!estado && PEDE_OBS.includes(estado) && obs.length < 10;
    const faltaRecebedor = !!estado && PEDE_RECEBEDOR.includes(estado) && recebedor.length < 3;
    erroTrat(selAcao, faltaAcao);
    erroTrat(campoObs, faltaObs);
    erroTrat(campoRecebedor, faltaRecebedor);
    if (faltaAcao || faltaObs || faltaRecebedor) {
      (faltaAcao ? selAcao : faltaRecebedor ? campoRecebedor : campoObs).focus();
      return;
    }

    const extra = {};
    if (obs) extra.obs = obs;
    if (PEDE_RECEBEDOR.includes(estado)) {
      extra.recebedor = recebedor;
      if (campoDoc.value.trim()) extra.doc = campoDoc.value.trim();
    }

    let o;
    const botaoTrat = $("#gs-trat-enviar");
    if (botaoTrat) botaoTrat.disabled = true;
    try {
      o = await Promise.resolve(dados.atualizarOcorrencia(emTratamento, estado, extra));
    } catch (erro) {
      console.warn("[VelozDB] ocorrência não atualizada:", erro && (erro.message || erro));
      avisar("Não foi possível atualizar", dados.modoBanco ? (window.VelozDB && window.VelozDB.mensagem ? window.VelozDB.mensagem(erro) : "Sem conexão com o servidor agora.") : "Tente de novo. Se continuar, fale com a Torre: 0800 700 8900, ramal 9099.");
      return;
    } finally {
      if (botaoTrat) botaoTrat.disabled = false;
    }
    fecharTrat();
    mostrarLista(o.protocolo);
    avisar(`Ocorrência ${o.protocolo} atualizada`, `${o.status}. O rastreio da carga ${o.codigo} já mostra a nova situação.`);
  });

  // abrir direto pela URL: ?ocorrencia=VLZ-0089241-SP (ou só o número do CT-e)
  const pedida = new URLSearchParams(location.search).get("ocorrencia");
  if (pedida) {
    const m = dados.buscar(pedida);
    if (m) abrir(m.cte);
  }
})();
