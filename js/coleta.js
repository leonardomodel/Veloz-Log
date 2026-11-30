/* VelozLog — Solicitar Coleta (portal-coleta.html) — DEMONSTRAÇÃO, sem envio ao servidor
   • etapas no topo acompanham onde o usuário está e o que já está completo
   • resumo à direita recalcula veículo, capacidade, chegada e condição comercial
   • NF-e: arrastar/selecionar XML (lê nNF e vNF do arquivo) ou colar a chave de 44 dígitos
   • confirmar gera o código (envio: VLZ-CTE-UF · devolução: COL-ANO-NNNN) e coloca a coleta no topo do histórico
   • "Salvar como Rascunho" guarda o formulário neste navegador (localStorage) */
(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) =>
    String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const avisar = (t, m) => window.VelozPortal && window.VelozPortal.avisar(t, m);
  const digitos = (t) => String(t).replace(/\D/g, "");
  const milhar = (n) => Number(n).toLocaleString("pt-BR");
  const reais = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const reduzMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const CHAVE_RASCUNHO = "velozlog:coleta-rascunho";
  const ANO = new Date().getFullYear();
  // logado pelo banco: nome da empresa do usuário; demonstração: Indústrias ABC
  const contaBanco = window.VelozManifestos && window.VelozManifestos.conta;
  const EMPRESA = (contaBanco && contaBanco.empresa && (contaBanco.empresa.nome_fantasia || contaBanco.empresa.razao_social)) || "Indústrias Metalúrgicas ABC";

  const form = $("#cl-form");
  const campos = {
    planta: $("#cl-planta"),
    janela: $("#cl-janela"),
    responsavel: $("#cl-responsavel"),
    telefone: $("#cl-telefone"),
    volumes: $("#cl-volumes"),
    peso: $("#cl-peso"),
    pedidoDev: $("#cl-pedido-dev"), // devolução: pedido entregue que volta ao CD
  };

  /* ---------------- pontos de coleta ---------------- */
  const PLANTAS = {
    vinhedo: { cidade: "Vinhedo", uf: "SP", empresa: EMPRESA, texto: "Vinhedo / SP - Planta Principal", curto: "Planta Vinhedo - SP", doca: "Galpão A-4" },
    technopark: { cidade: "Campinas", uf: "SP", empresa: EMPRESA, texto: "Campinas / SP - Techno Park", curto: "Techno Park Campinas", doca: "Doca Externa #12" },
    sumare: { cidade: "Sumaré", uf: "SP", empresa: EMPRESA, texto: "Sumaré / SP - Unidade Sumaré", curto: "Unidade Sumaré - SP", doca: "Doca 02" },
    fornecedor: { cidade: "Jundiaí", uf: "SP", empresa: "Aços Paulista (Fornecedor)", texto: "Jundiaí / SP - Fornecedor Homologado", curto: "Aços Paulista - Jundiaí", doca: "Doca Única" },
  };
  // ponto de coleta. Devolução: o endereço do destinatário do pedido entregue escolhido
  const planta = () => {
    if (tipoColeta() === "devolucao") {
      const m = pedidoDevolvido();
      if (m)
        return {
          empresa: m.dest,
          texto: `${m.cidade} / ${m.uf}${m.bairro ? ` - ${m.bairro}` : ""}`,
          curto: `${m.dest} - ${m.cidade}/${m.uf}`,
          doca: "Recebimento do destinatário",
          referencia: VM_COLETA.codigo(m),
        };
      return { empresa: "Destinatário do pedido", texto: "Escolha o pedido entregue", curto: "Destinatário", doca: "—", referencia: null };
    }
    return PLANTAS[campos.planta.value] || {
      empresa: EMPRESA,
      texto: campos.planta.selectedOptions[0].textContent,
      curto: campos.planta.selectedOptions[0].textContent.split(" (")[0],
      doca: "Doca a definir",
    };
  };

  // cadastro rápido de ponto
  const caixaNovo = $("#cl-novo-ponto-caixa");
  $("#cl-novo-ponto").addEventListener("click", () => {
    caixaNovo.hidden = !caixaNovo.hidden;
    if (!caixaNovo.hidden) $("#cl-novo-nome").focus();
  });
  $("#cl-novo-cancelar").addEventListener("click", () => (caixaNovo.hidden = true));
  $("#cl-novo-salvar").addEventListener("click", () => {
    const nome = $("#cl-novo-nome").value.trim();
    if (nome.length < 6) {
      $("#cl-novo-nome").focus();
      avisar("Novo ponto", "Informe o nome e o endereço do ponto de coleta.");
      return;
    }
    const op = new Option(nome, `novo-${Date.now()}`, true, true);
    campos.planta.add(op);
    caixaNovo.hidden = true;
    $("#cl-novo-nome").value = "";
    atualizar();
    avisar("Ponto cadastrado", "O novo ponto entra em homologação e já pode receber esta coleta.");
  });

  /* ---------------- máscaras ---------------- */
  campos.telefone.addEventListener("input", () => {
    const d = digitos(campos.telefone.value).slice(0, 11);
    let t = d;
    if (d.length > 2) t = `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length > 7) t = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
    campos.telefone.value = t;
  });

  campos.peso.addEventListener("input", () => {
    const d = digitos(campos.peso.value).slice(0, 5);
    campos.peso.value = d ? milhar(Number(d)) : "";
  });

  /* ---------------- acondicionamento ---------------- */
  const UNIDADES = {
    paletizada: { longa: "Paletes PBR (1,00 x 1,20m)", curta: "Paletes" },
    seca: { longa: "Volumes de Carga Seca", curta: "Volumes" },
    bobinas: { longa: "Bobinas / Rolos", curta: "Bobinas" },
    caixas: { longa: "Caixas Soltas", curta: "Caixas" },
  };
  const acond = () => $('input[name="acond"]:checked').value;

  /* ---------------- tipo de coleta: envio (VLZ-…) ou devolução de mercadoria (COL-…) ---------------- */
  //  • envio (VLZ): pedido NOVO — coleta na planta da empresa e entrega no destinatário
  //  • devolução (COL): busca no destinatário um produto JÁ ENTREGUE e leva de volta ao CD
  const tipoColeta = () => ($('input[name="tipo"]:checked') || { value: "envio" }).value;
  const DICAS_TIPO = {
    envio: "Novo pedido: coleta na sua planta e entrega no destinatário. Gera um código de rastreio VLZ.",
    devolucao: "Retorno de mercadoria: coletamos no destinatário um pedido já entregue e levamos de volta ao CD. Gera um protocolo COL.",
  };
  const VM_COLETA = window.VelozManifestos;
  // pedidos já entregues (situação atual, com ocorrências aplicadas) que podem voltar ao CD
  const ENTREGUES = VM_COLETA
    ? VM_COLETA.todos.map(VM_COLETA.efetivo).filter((m) => m.status === "entregue" && !m.devolvido)
    : [];
  campos.pedidoDev.insertAdjacentHTML(
    "beforeend",
    ENTREGUES.map((m) => {
      const cod = VM_COLETA.codigo(m);
      return `<option value="${esc(cod)}">${esc(cod)} • ${esc(m.dest)} • ${esc(m.cidade)}/${esc(m.uf)}</option>`;
    }).join(""),
  );
  const pedidoDevolvido = () => ENTREGUES.find((m) => VM_COLETA.codigo(m) === campos.pedidoDev.value) || null;

  const mostrarDicaTipo = () => {
    const devolucao = tipoColeta() === "devolucao";
    $("#cl-tipo-dica").textContent = DICAS_TIPO[tipoColeta()];
    $("#cl-campo-devolucao").hidden = !devolucao;
    $("#cl-campo-planta").hidden = devolucao;
    $("#cl-novo-ponto").hidden = devolucao;
    // resumo: devolução volta para o CD; envio vai para a triagem do hub
    $("#cl-r-coleta-rotulo").textContent = devolucao ? "Coleta no Destinatário" : "Ponto de Coleta";
    $("#cl-r-destino-rotulo").textContent = devolucao ? "Retorno ao CD" : "Destino de Triagem";
    $("#cl-r-destino").textContent = devolucao ? "CD Campinas (Hub SP-01)" : "Hub Central SP-01 (Campinas)";
    $("#cl-r-destino-sub").textContent = devolucao ? "Conferência e reintegração ao estoque" : "Cross-docking & Expedição Interestadual";
  };
  $$('input[name="tipo"]').forEach((r) => r.addEventListener("change", mostrarDicaTipo)); // atualizar() refaz o destino do envio
  // aberta com ?devolver=VLZ-…: já vem em "Devolução" com o pedido escolhido
  const pedirDevolucao = (new URLSearchParams(location.search).get("devolver") || "").toUpperCase();
  if (pedirDevolucao && ENTREGUES.some((m) => VM_COLETA.codigo(m) === pedirDevolucao)) {
    $('input[name="tipo"][value="devolucao"]').checked = true;
    campos.pedidoDev.value = pedirDevolucao;
  }
  mostrarDicaTipo();

  /* ---------------- notas fiscais ---------------- */
  // começa sem notas: o cliente vincula as NF-e desta coleta (XML ou chave de acesso)
  let notas = [];
  const listaNotas = $("#cl-notas");
  const erroChave = $("#cl-chave-erro");

  const formatarNumero = (n) => {
    const s = String(Number(n) % 1000000).padStart(6, "0");
    return `${s.slice(0, 3)}.${s.slice(3)}`;
  };

  function mostrarNotas() {
    listaNotas.innerHTML = notas
      .map(
        (n, i) => `<li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
          <span${n.chave ? ` title="Chave de acesso: ${esc(formatarChave(n.chave))}"` : ""}>NF-e ${esc(n.numero)} (${esc(reais(n.valor))})${
            n.chave ? `<small class="cl-nota-chave">${esc(n.chave.slice(0, 4))}…${esc(n.chave.slice(-4))}</small>` : ""
          }</span>
          <button type="button" data-remover="${i}" aria-label="Remover NF-e ${esc(n.numero)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>
          </button>
        </li>`,
      )
      .join("");
    atualizar();
  }

  // chave de 44 dígitos em grupos de 4 (mesmo formato do campo)
  const formatarChave = (d) => String(d).replace(/(\d{4})(?=\d)/g, "$1 ");

  function adicionarNota(nota) {
    if (notas.some((n) => n.numero === nota.numero || (nota.chave && n.chave === nota.chave))) {
      avisar("NF-e já vinculada", `A NF-e ${nota.numero} já está nesta coleta.`);
      return false;
    }
    notas.push(nota);
    mostrarNotas();
    return true;
  }

  listaNotas.addEventListener("click", (e) => {
    const b = e.target.closest("[data-remover]");
    if (!b) return;
    notas.splice(Number(b.dataset.remover), 1);
    mostrarNotas();
  });

  function erroNota(texto) {
    erroChave.textContent = texto;
    erroChave.hidden = !texto;
  }

  // chave de acesso: 44 dígitos; modelo nas posições 21-22 (55 = NF-e); nNF nas 26-34
  const campoChave = $("#cl-chave");
  campoChave.addEventListener("input", () => {
    const d = digitos(campoChave.value).slice(0, 44);
    campoChave.value = d.replace(/(\d{4})(?=\d)/g, "$1 ");
    erroNota("");
  });

  $("#cl-autopreencher").addEventListener("click", () => {
    const d = digitos(campoChave.value);
    if (d.length !== 44) {
      erroNota(`A chave de acesso tem 44 dígitos (você informou ${d.length}).`);
      campoChave.focus();
      return;
    }
    if (d.slice(20, 22) !== "55") {
      erroNota("Esta chave não é de NF-e modelo 55.");
      campoChave.focus();
      return;
    }
    // demonstração: o valor viria da consulta à SEFAZ
    const valor = 10000 + (Number(d.slice(-6)) % 90000);
    if (adicionarNota({ numero: formatarNumero(d.slice(25, 34)), valor, chave: d })) {
      campoChave.value = "";
      avisar("NF-e importada", "Dados da nota consultados na SEFAZ e vinculados à coleta.");
    }
  });

  // XML da NF-e: lê o número (nNF) e o valor total (vNF)
  async function lerXmls(arquivos) {
    let ok = 0;
    for (const arq of arquivos) {
      if (!/\.xml$/i.test(arq.name)) {
        erroNota(`"${arq.name}" não é um arquivo XML.`);
        continue;
      }
      try {
        const doc = new DOMParser().parseFromString(await arq.text(), "application/xml");
        if (doc.getElementsByTagName("parsererror").length) throw new Error("XML inválido");
        const texto = (tag) => {
          const el = doc.getElementsByTagName(tag)[0];
          return el ? el.textContent.trim() : "";
        };
        const nNF = texto("nNF");
        if (!nNF) throw new Error("sem nNF");
        // chave de acesso: <chNFe> do protocolo ou o Id="NFe…" da <infNFe>
        const inf = doc.getElementsByTagName("infNFe")[0];
        const chave = digitos(texto("chNFe") || (inf && inf.getAttribute("Id")) || "");
        // destinatário da nota = para quem vai o pedido VLZ (coleta para envio)
        const destEl = doc.getElementsByTagName("dest")[0];
        const deDest = (tag) => {
          const el = destEl && destEl.getElementsByTagName(tag)[0];
          return el ? el.textContent.trim() : "";
        };
        const dest = destEl && deDest("xMun") ? { nome: deDest("xNome"), cidade: deDest("xMun"), uf: deDest("UF").toUpperCase() } : null;
        const nota = { numero: formatarNumero(nNF), valor: Number(texto("vNF")) || 0, chave: chave.length === 44 ? chave : null, dest };
        if (adicionarNota(nota)) {
          ok++;
          // os 44 dígitos aparecem no campo da chave (já conferidos com o XML)
          if (nota.chave) campoChave.value = formatarChave(nota.chave);
          // volumes e peso do XML (<qVol>, <pesoB>) só se o cliente ainda não preencheu
          const qVol = parseInt(texto("qVol"), 10);
          const pesoB = parseFloat(texto("pesoB") || texto("pesoL"));
          if (!campos.volumes.value && qVol >= 1) campos.volumes.value = Math.min(qVol, 60);
          if (!campos.peso.value && pesoB > 0) campos.peso.value = milhar(Math.ceil(pesoB));
          atualizar();
        }
      } catch {
        erroNota(`"${arq.name}" não parece ser o XML de uma NF-e.`);
      }
    }
    if (ok) avisar("XML importado", `${ok} NF-e vinculada${ok > 1 ? "s" : ""} à coleta. Chave de acesso preenchida a partir do XML.`);
  }

  const soltar = $("#cl-soltar");
  const arquivos = $("#cl-arquivos");
  arquivos.addEventListener("change", () => {
    erroNota("");
    lerXmls([...arquivos.files]);
    arquivos.value = "";
  });
  ["dragenter", "dragover"].forEach((ev) =>
    soltar.addEventListener(ev, (e) => {
      e.preventDefault();
      soltar.classList.add("cl-arrastando");
    }),
  );
  ["dragleave", "drop"].forEach((ev) =>
    soltar.addEventListener(ev, (e) => {
      e.preventDefault();
      soltar.classList.remove("cl-arrastando");
    }),
  );
  soltar.addEventListener("drop", (e) => {
    e.stopPropagation(); // já tratado aqui (não repete no document)
    erroNota("");
    lerXmls([...e.dataTransfer.files]);
  });
  // clique na área: abre o seletor de arquivos direto (alguns navegadores ignoram o <label>
  // quando o campo de arquivo está escondido)
  soltar.addEventListener("click", (e) => {
    if (e.target === arquivos) return;
    e.preventDefault();
    arquivos.click();
  });
  soltar.setAttribute("tabindex", "0");
  soltar.setAttribute("role", "button");
  soltar.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      arquivos.click();
    }
  });
  // arrastou o XML para fora da área? Lê do mesmo jeito (e destaca a área enquanto arrasta)
  const temArquivo = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
  document.addEventListener("dragover", (e) => {
    if (!temArquivo(e)) return;
    e.preventDefault();
    soltar.classList.add("cl-arrastando");
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) soltar.classList.remove("cl-arrastando");
  });
  document.addEventListener("drop", (e) => {
    if (!temArquivo(e)) return;
    e.preventDefault();
    soltar.classList.remove("cl-arrastando");
    erroNota("");
    lerXmls([...e.dataTransfer.files]);
  });

  /* ---------------- validação ---------------- */
  const pesoKg = () => Number(digitos(campos.peso.value)) || 0;
  const volumes = () => Number(campos.volumes.value) || 0;

  const REGRAS = {
    // devolução: precisa escolher qual pedido entregue volta ao CD
    pedidoDev: () => tipoColeta() !== "devolucao" || !!pedidoDevolvido(),
    responsavel: () => campos.responsavel.value.trim().length >= 3,
    telefone: () => digitos(campos.telefone.value).length >= 10,
    volumes: () => volumes() >= 1 && volumes() <= 60,
    peso: () => pesoKg() >= 1 && pesoKg() <= 30000,
  };

  function mostrarErro(nome, mostrar) {
    const caixa = campos[nome].closest(".cl-campo");
    caixa.classList.toggle("cl-invalido", mostrar);
    $(".cl-erro", caixa).hidden = !mostrar;
    campos[nome].setAttribute("aria-invalid", String(mostrar));
  }

  // apaga o erro assim que o campo fica certo
  Object.keys(REGRAS).forEach((nome) =>
    campos[nome].addEventListener("input", () => {
      if (campos[nome].getAttribute("aria-invalid") === "true" && REGRAS[nome]()) mostrarErro(nome, false);
    }),
  );

  const etapaValida = {
    1: () => REGRAS.pedidoDev() && REGRAS.responsavel() && REGRAS.telefone(),
    2: () => REGRAS.volumes() && REGRAS.peso() && notas.length > 0,
    3: () => etapaValida[1]() && etapaValida[2](),
    4: () => confirmado,
  };

  /* ---------------- resumo ---------------- */
  function veiculoIndicado(kg, vol) {
    if (kg <= 1600 && vol <= 4) return "VUC Baú";
    if (kg <= 4000 && vol <= 8) return "Toco ou VUC Sider";
    if (kg <= 8000 && vol <= 14) return "Truck 6x2";
    if (kg <= 14000 && vol <= 20) return "Bitruck 8x2";
    return "Carreta LS Sider";
  }

  function chegada() {
    const dia = $('input[name="data"]:checked').value === "hoje" ? "Hoje" : "Amanhã";
    const [h, m] = campos.janela.value.split("|")[0].split(":").map(Number);
    const total = h * 60 + m + 90; // frota chega até 1h30 depois da abertura da janela
    const hh = String(Math.floor(total / 60) % 24).padStart(2, "0");
    const mm = String(total % 60).padStart(2, "0");
    return `${dia} até às ${hh}:${mm}`;
  }

  function condicao() {
    const extras = [];
    if (form.elements.ajudante.checked) extras.push("Ajudante");
    if (form.elements.escolta.checked) extras.push("Escolta");
    if (!extras.length) return "Incluso em Contrato Faturado";
    return `Contrato Faturado + ${extras.join(" e ")}`;
  }

  // "CURITIBA" → "Curitiba" (as notas vêm em maiúsculas)
  const nomeProprio = (t) =>
    String(t || "").toLowerCase().replace(/(^|\s|-)(\S)/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, (x) => x.toLowerCase());
  // destinatários diferentes nas NF-e da coleta (cada pedido VLZ vai para um destino só)
  function destinosDasNotas() {
    const vistos = new Map();
    notas.filter((n) => n.dest).forEach((n) => vistos.set(`${n.dest.nome}|${n.dest.cidade}|${n.dest.uf}`, n.dest));
    return [...vistos.values()];
  }
  function destinoEnvio() {
    const d = destinosDasNotas();
    return d.length === 1 ? { nome: nomeProprio(d[0].nome), cidade: nomeProprio(d[0].cidade), uf: d[0].uf } : null;
  }
  // resumo: envio mostra para quem vai (da NF-e); devolução volta ao CD
  function mostrarDestinoResumo() {
    if (tipoColeta() === "devolucao") return; // mostrarDicaTipo cuida (Retorno ao CD)
    const d = destinoEnvio();
    const varios = destinosDasNotas().length > 1;
    $("#cl-r-destino-rotulo").textContent = d ? "Entrega em" : "Destino de Triagem";
    $("#cl-r-destino").textContent = d ? d.nome : varios ? "Destinatários diferentes nas NF-e" : "Hub Central SP-01 (Campinas)";
    $("#cl-r-destino-sub").textContent = d
      ? `${d.cidade}/${d.uf} • via Hub SP-01 (Campinas)`
      : varios
        ? "Cada pedido vai para um destino: separe as notas em coletas diferentes"
        : "Importe a NF-e para definir o destinatário";
  }

  function atualizar() {
    mostrarDestinoResumo();
    const p = planta();
    const unidade = UNIDADES[acond()];
    $("#cl-volumes-unidade").textContent = unidade.longa;
    $("#cl-r-empresa").textContent = p.empresa;
    $("#cl-r-planta").textContent = p.texto;
    $("#cl-r-veiculo").textContent = veiculoIndicado(pesoKg(), volumes());
    $("#cl-r-capacidade").textContent = `${volumes() || 0} ${unidade.curta} (${milhar(pesoKg())} kg)`;
    $("#cl-r-chegada").textContent = chegada();
    $("#cl-r-condicao").textContent = condicao();
    marcarEtapas();
  }

  form.addEventListener("input", atualizar);
  form.addEventListener("change", atualizar);

  /* ---------------- etapas ---------------- */
  let etapaAtual = 2; // a tela abre com o endereço já preenchido: próxima etapa é a carga
  let confirmado = false;
  const botoesEtapa = $$("#cl-etapas button");

  function marcarEtapas() {
    botoesEtapa.forEach((b) => {
      const n = Number(b.dataset.etapa);
      const atual = n === etapaAtual && !confirmado;
      const feita = etapaValida[n]() && !atual;
      b.classList.toggle("cl-atual", atual);
      b.classList.toggle("cl-feita", feita);
      b.querySelector(".cl-etapa-num").innerHTML = feita
        ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>'
        : n;
      b.querySelector("small").textContent = `Etapa 0${n}${atual ? " (Em Curso)" : ""}`;
      if (atual) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
  }

  function irParaEtapa(n) {
    if (n === etapaAtual) return;
    etapaAtual = n;
    marcarEtapas();
  }

  // a etapa "em curso" segue a seção onde o usuário está mexendo
  form.addEventListener("focusin", (e) => {
    const secao = e.target.closest("[data-secao]");
    if (secao) irParaEtapa(Number(secao.dataset.secao));
  });
  $("#cl-resumo").addEventListener("focusin", () => irParaEtapa(4));

  botoesEtapa.forEach((b) =>
    b.addEventListener("click", () => {
      const alvo = document.getElementById(b.dataset.ir);
      irParaEtapa(Number(b.dataset.etapa));
      const topo = alvo.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: topo, behavior: reduzMovimento ? "auto" : "smooth" });
    }),
  );

  /* ---------------- histórico ---------------- */
  const hoje = new Date();
  const dataCurta = (dias) => {
    const d = new Date(hoje);
    d.setDate(d.getDate() - dias);
    return d.toLocaleDateString("pt-BR");
  };

  const STATUS = {
    alocacao: { texto: "Aguardando Alocação", classe: "cl-st-alocacao", icone: "ponto" },
    caminho: { texto: "Motorista a Caminho", classe: "cl-st-caminho", icone: "ponto" },
    hub: { texto: "Coletado e no Hub SP-01", classe: "cl-st-hub", icone: "hub" },
    concluido: { texto: "Concluído com Canhoto", classe: "cl-st-concluido", icone: "ok" },
  };
  const ICONES_STATUS = {
    ponto: "<i></i>",
    hub: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.5" /><circle cx="12" cy="3.5" r="1.8" /><circle cx="12" cy="20.5" r="1.8" /><circle cx="3.5" cy="12" r="1.8" /><circle cx="20.5" cy="12" r="1.8" /><path d="M12 5.3v4.2M12 14.5v4.2M5.3 12h4.2M14.5 12h4.2" /></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>',
  };

  // coletas: mesma lista do rastreio (/js/manifestos.js) — o protocolo COL-… também
  // pode ser consultado em "Rastrear Pedido" (home) e na página de rastreio.
  // As confirmadas neste navegador entram no início (ver "início", mais abaixo).
  const rastreioDe = (protocolo) => `/rastreio.html?codigo=${encodeURIComponent(protocolo)}&de=coleta`;
  const ACAO_POR_STATUS = {
    alocacao: (c) => ({ texto: "Acompanhar", href: rastreioDe(c.protocolo) }),
    caminho: (c) => ({ texto: "Acompanhar", href: rastreioDe(c.protocolo) }),
    hub: () => ({ texto: "Ver CTE", href: "/portal-manifestos.html" }),
    concluido: () => ({ texto: "Comprovante", href: "/portal-manifestos.html" }),
  };
  const comAcao = (c) => ({ ...c, acao: (ACAO_POR_STATUS[c.status] || ACAO_POR_STATUS.alocacao)(c) });
  const historico = (window.VelozManifestos ? window.VelozManifestos.coletas() : [])
    .filter((c) => !c.criada || !(window.VelozManifestos.coletasSolicitadas().some((s) => s.protocolo === c.protocolo)))
    .map(comAcao);

  const linhas = $("#cl-linhas");
  function mostrarHistorico(novo = null) {
    linhas.innerHTML = historico
      .map((h) => {
        const st = STATUS[h.status];
        return `<tr class="${h === novo ? "cl-nova-linha" : ""}">
          <td><strong class="cl-protocolo-cel">${esc(h.protocolo)}</strong><small>${esc(h.data)}${
            h.tipo === "devolucao" || /^COL/.test(h.protocolo) ? '<span class="cl-tag-devolucao">Devolução</span>' : ""
          }</small></td>
          <td><strong>${esc(h.origem)}</strong><small>${esc(h.doca)}</small></td>
          <td><strong>${esc(h.veiculo)}</strong><small>${esc(h.motorista)}</small></td>
          <td class="cl-volume">${esc(h.vol)} ·<br>${esc(milhar(h.kg))} kg</td>
          <td><span class="cl-status ${st.classe}">${ICONES_STATUS[st.icone]}${esc(st.texto)}</span></td>
          <td class="cl-acao">${
            h.acao.href
              ? `<a href="${esc(h.acao.href)}">${esc(h.acao.texto)}</a>`
              : `<button type="button" data-detalhe="${esc(h.protocolo)}">${esc(h.acao.texto)}</button>`
          }</td>
        </tr>`;
      })
      .join("");
  }

  linhas.addEventListener("click", (e) => {
    const b = e.target.closest("[data-detalhe]");
    if (b)
      avisar(b.dataset.detalhe, "A Torre de Controle está alocando o veículo. Você recebe o motorista e a placa em instantes.");
  });

  /* ---------------- coletas confirmadas (guardadas neste navegador) ---------------- */
  const CHAVE_COLETAS = "velozlog:coletas"; // a mesma lida pelo /js/manifestos.js
  function lerColetas() {
    try {
      const l = JSON.parse(localStorage.getItem(CHAVE_COLETAS) || "[]");
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  }
  function guardarColeta(c) {
    try {
      localStorage.setItem(CHAVE_COLETAS, JSON.stringify([{ ...c, criada: Date.now() }, ...lerColetas()].slice(0, 20)));
    } catch {
      /* sem armazenamento: fica só nesta visita */
    }
  }

  /* ---------------- confirmar ---------------- */
  const botaoConfirmar = $("#cl-confirmar");
  const rotuloConfirmar = $("span", botaoConfirmar);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (confirmado) return;

    const invalidos = Object.keys(REGRAS).filter((nome) => !REGRAS[nome]());
    Object.keys(REGRAS).forEach((nome) => mostrarErro(nome, invalidos.includes(nome)));
    if (!notas.length) erroNota("Vincule ao menos uma NF-e (XML ou chave de acesso).");

    if (tipoColeta() === "envio" && window.VelozManifestos && window.VelozManifestos.modoBanco && notas.length && !destinoEnvio() && destinosDasNotas().length <= 1) {
      erroNota("Importe o XML da NF-e: o destinatário do pedido VLZ vem da nota (a chave de acesso sozinha não traz o destino).");
      campoChave.scrollIntoView({ behavior: reduzMovimento ? "auto" : "smooth", block: "center" });
      return;
    }
    if (tipoColeta() === "envio" && destinosDasNotas().length > 1) {
      erroNota("As NF-e têm destinatários diferentes. Cada pedido vai para um destino só: separe as notas em coletas diferentes.");
      campoChave.scrollIntoView({ behavior: reduzMovimento ? "auto" : "smooth", block: "center" });
      return;
    }
    if (invalidos.length || !notas.length) {
      const primeiro = invalidos.length ? campos[invalidos[0]] : campoChave;
      primeiro.focus({ preventScroll: true });
      const topo = primeiro.getBoundingClientRect().top + window.scrollY - 140;
      window.scrollTo({ top: topo, behavior: reduzMovimento ? "auto" : "smooth" });
      return;
    }

    botaoConfirmar.disabled = true;
    botaoConfirmar.classList.add("cl-carregando");
    rotuloConfirmar.textContent = "Alocando frota…";

    setTimeout(async () => {
      const p = planta();
      // devolução de mercadoria: protocolo COL-ANO-NNNN (próximo livre)
      // coleta para envio: código de rastreio VLZ-{CT-e}-{UF}, na mesma sequência das remessas
      const devolucao = tipoColeta() === "devolucao";
      const numero = historico.reduce((m, h) => Math.max(m, /^COL/.test(h.protocolo) ? parseInt(String(h.protocolo).split("-").pop(), 10) || 0 : 0), 8841) + 1;
      const VM = window.VelozManifestos;
      let protocolo;
      // logado pelo banco (Supabase): o banco gera o código e guarda a coleta da empresa
      const noBanco = VM && VM.solicitarColeta({
        tipo: devolucao ? "devolucao" : "envio",
        origem: p.curto,
        doca: p.doca,
        veiculo: veiculoIndicado(pesoKg(), volumes()),
        volumes_texto: `${volumes()} ${UNIDADES[acond()].curta}`,
        peso_kg: pesoKg(),
        volumes: volumes(),
        cidade_origem: p.cidade || "Campinas", // envio: o pedido VLZ sai desta planta
        uf_origem: p.uf || "SP",
        referencia: devolucao ? p.referencia : null, // pedido entregue que volta ao CD
        // envio: para quem vai o pedido VLZ (destinatário da NF-e)
        destinatario: !devolucao && destinoEnvio() ? destinoEnvio().nome : null,
        cidade_destino: !devolucao && destinoEnvio() ? destinoEnvio().cidade : null,
        uf_destino: !devolucao && destinoEnvio() ? destinoEnvio().uf : null,
        notas: notas.map((n) => n.numero).join(", "),
      });
      if (noBanco) {
        try {
          protocolo = await noBanco;
        } catch (erro) {
          console.warn("[VelozDB] coleta não gravada:", erro.message || erro);
          botaoConfirmar.disabled = false;
          botaoConfirmar.classList.remove("cl-carregando");
          rotuloConfirmar.textContent = "Confirmar Agendamento de Coleta";
          avisar("Coleta não agendada", `${(window.VelozDB && window.VelozDB.mensagem ? window.VelozDB.mensagem(erro) : "Sem conexão com o servidor agora.")} Os dados continuam no formulário.`);
          return;
        }
      } else {
        protocolo = devolucao || !VM ? `COL-${ANO}-${numero}` : VM.novoCodigoColeta("SP");
      }
      const agora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      const nova = {
        protocolo,
        data: `Hoje, ${agora}`,
        origem: p.curto,
        doca: p.doca,
        veiculo: veiculoIndicado(pesoKg(), volumes()),
        motorista: "Alocação em andamento",
        vol: `${volumes()} ${UNIDADES[acond()].curta}`,
        kg: pesoKg(),
        status: "alocacao",
        tipo: devolucao ? "devolucao" : "envio",
        referencia: devolucao ? p.referencia : null,
        destinatario: !devolucao && destinoEnvio() ? destinoEnvio().nome : null,
        cidadeDestino: !devolucao && destinoEnvio() ? destinoEnvio().cidade : null,
        ufDestino: !devolucao && destinoEnvio() ? destinoEnvio().uf : null,
        notas: notas.map((n) => n.numero).join(", "),
        acao: { texto: "Acompanhar", href: rastreioDe(protocolo) },
      };
      historico.unshift(nova);
      mostrarHistorico(nova);
      // aparece de novo ao voltar e conta em "Coletas agendadas" da Visão Geral (no banco, já foi gravada)
      if (!noBanco) guardarColeta(nova);

      confirmado = true;
      marcarEtapas();
      $("#cl-protocolo-numero").textContent = protocolo;
      $("#cl-protocolo-rotulo").textContent = devolucao ? "Coleta de devolução • Protocolo" : "Coleta agendada • Código de rastreio";
      $("#cl-protocolo").hidden = false;
      botaoConfirmar.hidden = true;
      $("#cl-rascunho").hidden = true;
      botaoConfirmar.disabled = false;
      botaoConfirmar.classList.remove("cl-carregando");
      rotuloConfirmar.textContent = "Confirmar Agendamento de Coleta";
      try {
        localStorage.removeItem(CHAVE_RASCUNHO);
      } catch {
        /* ignora */
      }
      avisar(
        devolucao ? "Coleta de devolução agendada" : "Coleta agendada",
        `${devolucao ? "Protocolo" : "Código de rastreio"} ${protocolo} • ${chegada()}. Acompanhe pelo histórico abaixo.`,
      );
    }, 900);
  });

  $("#cl-nova").addEventListener("click", () => {
    confirmado = false;
    etapaAtual = 1;
    $("#cl-protocolo").hidden = true;
    botaoConfirmar.hidden = false;
    $("#cl-rascunho").hidden = false;
    notas = [];
    mostrarNotas();
    const topo = $("#cl-secao-1").getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top: topo, behavior: reduzMovimento ? "auto" : "smooth" });
  });

  /* ---------------- rascunho ---------------- */
  function lerFormulario() {
    return {
      tipo: tipoColeta(),
      pedidoDev: campos.pedidoDev.value,
      planta: campos.planta.value,
      data: $('input[name="data"]:checked').value,
      janela: campos.janela.value,
      responsavel: campos.responsavel.value,
      telefone: campos.telefone.value,
      acond: acond(),
      volumes: campos.volumes.value,
      peso: campos.peso.value,
      notas,
      plataforma: form.elements.plataforma.checked,
      ajudante: form.elements.ajudante.checked,
      escolta: form.elements.escolta.checked,
    };
  }

  function aplicarFormulario(r) {
    const tipo = $(`input[name="tipo"][value="${r.tipo}"]`);
    if (tipo) tipo.checked = true;
    if ([...campos.pedidoDev.options].some((o) => o.value === r.pedidoDev)) campos.pedidoDev.value = r.pedidoDev;
    mostrarDicaTipo();
    if ([...campos.planta.options].some((o) => o.value === r.planta)) campos.planta.value = r.planta;
    const data = $(`input[name="data"][value="${r.data}"]`);
    if (data) data.checked = true;
    if ([...campos.janela.options].some((o) => o.value === r.janela)) campos.janela.value = r.janela;
    campos.responsavel.value = r.responsavel || "";
    campos.telefone.value = r.telefone || "";
    const ac = $(`input[name="acond"][value="${r.acond}"]`);
    if (ac) ac.checked = true;
    campos.volumes.value = r.volumes || "";
    campos.peso.value = r.peso || "";
    notas = Array.isArray(r.notas) ? r.notas : [];
    ["plataforma", "ajudante", "escolta"].forEach((n) => (form.elements[n].checked = !!r[n]));
  }

  $("#cl-rascunho").addEventListener("click", () => {
    try {
      localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(lerFormulario()));
      avisar("Rascunho salvo", "Ao voltar para esta tela, a solicitação continua de onde parou.");
    } catch {
      avisar("Rascunho", "Não foi possível salvar neste navegador.");
    }
  });

  /* ---------------- ajuda ---------------- */
  // mesmo canal dos outros "Chamar" do site: WhatsApp do gestor de conta
  $("#cl-chamar").addEventListener("click", (e) => {
    const texto = `Olá, Tatiane! Sou da ${EMPRESA} e tenho uma dúvida de cubagem na coleta da ${planta().curto} (${volumes() || 0} ${UNIDADES[acond()].curta}, ${milhar(pesoKg())} kg).`;
    if (window.VelozWhatsApp) window.VelozWhatsApp.conversar(texto, e.currentTarget);
    else avisar("Gestor de conta", "Fale com a Tatiane Moreira: 0800 700 8900, ramal 9099.");
  });

  /* ---------------- início ---------------- */
  let restaurou = false;
  try {
    const salvo = localStorage.getItem(CHAVE_RASCUNHO);
    if (salvo) {
      aplicarFormulario(JSON.parse(salvo));
      restaurou = true;
    }
  } catch {
    /* sem rascunho */
  }

  // coletas já confirmadas neste navegador continuam no histórico
  const salvas = window.VelozManifestos ? window.VelozManifestos.coletasSolicitadas() : lerColetas();
  const hojeTexto = new Date().toDateString();
  // pedidos VLZ criados por "Coleta para Envio" (no banco são remessas): entram no histórico
  const VMH = window.VelozManifestos;
  const ETAPA_PARA_COLETA = (m) =>
    m.status === "coleta"
      ? ["veiculo_selecionado", "em_rota_coleta"].includes(m.etapaAtual) ? "caminho" : "alocacao"
      : m.status === "hub" ? "hub" : "concluido";
  const pedidos = (VMH && VMH.pedidosDeColeta ? VMH.pedidosDeColeta() : []).map((m) => ({
    protocolo: VMH.codigo(m),
    tipo: "envio",
    criada: m.criadoEm ? Date.parse(m.criadoEm) : Date.now(),
    origem: VMH.origem(m).nome,
    doca: `Entrega em ${m.cidade}/${m.uf}`,
    veiculo: m.rotulo,
    motorista: m.prevNota || "",
    vol: `${m.vols} vol.`,
    kg: m.kg,
    status: ETAPA_PARA_COLETA(m),
  }));
  const todasSalvas = [...salvas, ...pedidos].sort((a, b) => (b.criada || 0) - (a.criada || 0));
  todasSalvas.forEach((c) => {
    // "Hoje, 14:20" só vale no mesmo dia; depois mostra a data
    const d = new Date(c.criada || Date.now());
    const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() !== hojeTexto) c.data = `${d.toLocaleDateString("pt-BR")}, ${hm}`;
    else if (!c.data) c.data = `Hoje, ${hm}`;
  });
  historico.unshift(...todasSalvas.map(comAcao)); // "Acompanhar" abre o rastreio

  mostrarNotas();
  mostrarHistorico();
  if (restaurou) setTimeout(() => avisar("Rascunho restaurado", "Continuamos a solicitação que você salvou."), 400);
})();
