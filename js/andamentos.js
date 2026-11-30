/* VelozLog — LANÇAR OCORRÊNCIA (andamento das cargas) • Manifestos & CTEs • só EQUIPE VelozLog
   Pedido VLZ:    Pedido registrado → Aguardando NF-e → NF-e emitida → Veículo selecionado →
                  Em rota para coleta → Coletado → Recebido no CD → Aguardando despacho → Despachado →
                  Em trânsito → Chegada à base de destino → Saiu para entrega → Entregue
   Devolução COL: Devolução solicitada → Aguardando NF de devolução → NF de devolução emitida →
                  Veículo selecionado → Em rota para coleta → Mercadoria coletada →
                  Em trânsito para o CD → Recebida no CD
   • A janela oferece SÓ a próxima etapa; o banco (lancar_andamento) confere de novo a ordem e
     se quem lança é da equipe.
   • Botões "Lançar ocorrência": [data-andamento="VLZ-…|COL-…"] (montados pelo /js/gestao.js). */
(() => {
  "use strict";

  const dados = window.VelozManifestos;
  const janela = document.getElementById("gs-and-janela");
  if (!dados || !janela || !dados.ehEquipe) return; // cliente: só acompanha

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) =>
    String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const avisar = (t, m) => window.VelozPortal && window.VelozPortal.avisar(t, m);

  const form = $("#gs-and-form");
  const selEtapa = $("#gs-and-etapa");
  const aviso = $("#gs-and-aviso");
  const botao = $("#gs-and-enviar");
  const CAMPOS = {
    nf: $("#gs-and-nf"),
    veiculo: $("#gs-and-veiculo"),
    motorista: $("#gs-and-motorista"),
    recebedor: $("#gs-and-recebedor"),
    doc: $("#gs-and-doc"),
  };
  // obrigatórios quando a etapa pede (os outros campos da etapa são opcionais)
  const OBRIGATORIOS = { nf: "Informe o número da NF-e.", veiculo: "Informe o veículo (tipo e placa).", recebedor: "Informe quem recebeu a carga." };

  let carga = null; // carga aberta na janela

  // "Veículo selecionado": sugestões da frota e dos motoristas cadastrados (Administração).
  // Escolheu o caminhão → o motorista habitual dele já vem preenchido.
  const VEICULOS = dados.veiculosCadastrados || [];
  const MOTORISTAS = dados.motoristasCadastrados || [];
  const textoVeiculo = (v) => `${v.tipo}${v.carroceria ? " " + v.carroceria : ""} • placa ${v.placa}`;
  function sugestoes(id, itens) {
    if (!itens.length) return;
    const lista = document.createElement("datalist");
    lista.id = id;
    lista.innerHTML = itens.map((t) => `<option value="${esc(t)}"></option>`).join("");
    janela.appendChild(lista);
  }
  sugestoes("gs-and-lista-veiculos", VEICULOS.map(textoVeiculo));
  sugestoes("gs-and-lista-motoristas", MOTORISTAS.map((m) => m.nome));
  if (VEICULOS.length) CAMPOS.veiculo.setAttribute("list", "gs-and-lista-veiculos");
  if (MOTORISTAS.length) CAMPOS.motorista.setAttribute("list", "gs-and-lista-motoristas");
  CAMPOS.veiculo.addEventListener("change", () => {
    const v = VEICULOS.find((x) => textoVeiculo(x) === CAMPOS.veiculo.value);
    const m = v && MOTORISTAS.find((x) => x.veiculo_id === v.id);
    if (m && !CAMPOS.motorista.value) CAMPOS.motorista.value = m.nome;
  });

  const etapasDe = (m) => dados.ETAPAS[m.tipoAndamento] || {};
  const proximasDe = (m) => ((etapasDe(m)[m.etapaAtual] || {}).proximas || []);

  function erro(campo, mostrar, texto) {
    const caixa = campo.closest(".gs-oc-campo");
    caixa.classList.toggle("gs-oc-invalido", mostrar);
    const msg = $(".gs-oc-erro", caixa);
    if (msg) {
      if (texto) msg.textContent = texto;
      msg.hidden = !mostrar;
    }
    campo.setAttribute("aria-invalid", String(mostrar));
  }

  // mostra só os campos que a etapa escolhida pede
  function ajustarCampos() {
    const etapa = etapasDe(carga)[selEtapa.value] || {};
    const pede = etapa.campos || [];
    janela.querySelectorAll("[data-and-campo]").forEach((el) => (el.hidden = !pede.includes(el.dataset.andCampo)));
    [selEtapa, ...Object.values(CAMPOS)].forEach((c) => erro(c, false));
    aviso.hidden = true;
  }
  selEtapa.addEventListener("change", ajustarCampos);

  function abrir(codigo) {
    carga = dados.buscar(codigo);
    if (!carga || !carga.tipoAndamento) {
      avisar("Carga não encontrada", `Não foi possível abrir o andamento de ${codigo}.`);
      return;
    }
    const etapas = etapasDe(carga);
    const atual = etapas[carga.etapaAtual] || { titulo: carga.etapaAtual };
    const proximas = proximasDe(carga);
    const devolucao = carga.tipoAndamento === "devolucao";

    $("#gs-and-codigo").textContent = dados.codigo(carga);
    $("#gs-and-resumo").innerHTML = [
      ["Tipo", devolucao ? "Devolução (COL) • destinatário → CD" : "Pedido de entrega (VLZ)"],
      ["Origem", devolucao ? carga.origemInfo && carga.origemInfo.nome : dados.origem(carga).nome],
      ["Destino", devolucao ? "CD Campinas (Hub SP-01)" : `${carga.dest} • ${carga.cidade}/${carga.uf}`],
      ["Etapa atual", atual.titulo],
    ]
      .map(([dt, dd]) => `<div><dt>${esc(dt)}</dt><dd>${esc(dd || "—")}</dd></div>`)
      .join("");

    // andamento já lançado (mais recente primeiro)
    const lancados = (carga.eventos || []).filter((e) => e.etapa || e.tipo === "ocorrencia");
    $("#gs-and-linha").innerHTML = lancados.length
      ? lancados
          .map(
            (e, i) => `<li class="gs-trat-passo gs-trat-${e.tipo === "ocorrencia" ? "aberta" : "andamento"}${i === 0 ? " gs-trat-atual" : ""}">
              <span class="gs-trat-ponto" aria-hidden="true"></span>
              <div><strong>${esc(e.titulo)}</strong>${e.texto || e.local ? `<p>${esc([e.local, e.texto].filter(Boolean).join(" • "))}</p>` : ""}</div>
              <small>${esc(e.quando || "")}</small>
            </li>`,
          )
          .join("")
      : `<li class="gs-trat-passo gs-trat-aberta gs-trat-atual"><span class="gs-trat-ponto" aria-hidden="true"></span><div><strong>${esc(atual.titulo)}</strong></div></li>`;

    // só as próximas etapas possíveis
    selEtapa.innerHTML =
      '<option value="">Selecione…</option>' +
      proximas.map((e) => `<option value="${e}">${esc(etapas[e].titulo)}</option>`).join("");
    if (proximas.length === 1) selEtapa.value = proximas[0];
    form.reset();
    if (proximas.length === 1) selEtapa.value = proximas[0];
    ajustarCampos();

    const concluida = !proximas.length;
    janela.querySelectorAll("[data-and-form]").forEach((el) => (el.hidden = concluida));
    botao.hidden = concluida;
    if (concluida) {
      aviso.hidden = false;
      aviso.textContent = devolucao ? "Devolução concluída: a mercadoria já foi recebida no CD." : "Pedido concluído: a carga já foi entregue.";
    }

    if (typeof janela.showModal === "function") janela.showModal();
    else janela.setAttribute("open", "");
    (concluida ? $("[data-and-fechar]", janela) : selEtapa).focus();
  }

  const fechar = () => (typeof janela.close === "function" ? janela.close() : janela.removeAttribute("open"));

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-andamento]");
    if (b) {
      e.preventDefault();
      e.stopPropagation(); // a linha da tabela também abre o POD: aqui é só o andamento
      abrir(b.dataset.andamento);
    } else if (e.target.closest("[data-and-fechar]")) fechar();
  });
  janela.addEventListener("click", (e) => {
    if (e.target === janela) fechar();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const etapa = selEtapa.value;
    erro(selEtapa, !etapa);
    if (!etapa) return selEtapa.focus();

    const pede = (etapasDe(carga)[etapa] || {}).campos || [];
    const faltando = pede.filter((c) => OBRIGATORIOS[c] && !CAMPOS[c].value.trim());
    pede.forEach((c) => erro(CAMPOS[c], faltando.includes(c), OBRIGATORIOS[c]));
    if (faltando.length) return CAMPOS[faltando[0]].focus();

    const extra = {};
    pede.forEach((c) => CAMPOS[c].value.trim() && (extra[c] = CAMPOS[c].value.trim()));
    const local = $("#gs-and-local").value.trim();
    const obs = $("#gs-and-obs").value.trim();
    if (local) extra.local = local;
    if (obs) extra.obs = obs;

    botao.disabled = true;
    botao.textContent = "Lançando…";
    try {
      const r = await dados.lancarAndamento(dados.codigo(carga), etapa, extra);
      fechar();
      avisar(`${dados.codigo(carga)} • ${r.titulo}`, "Andamento lançado. O rastreio e o portal do cliente já mostram a nova etapa.");
      // os dados do banco já foram atualizados (sincronizar): redesenha a tela com eles
      setTimeout(() => location.reload(), 900);
    } catch (falha) {
      // a mensagem do banco explica (etapa fora de ordem, sem permissão, campo faltando…)
      aviso.hidden = false;
      aviso.textContent = `Não foi lançado: ${(window.VelozDB && window.VelozDB.mensagem ? window.VelozDB.mensagem(falha) : "Sem conexão com o servidor agora.")}`;
    } finally {
      botao.disabled = false;
      botao.textContent = "Lançar Ocorrência";
    }
  });
})();
